/**
 * Index proof: runs the real listing queries twice, once forced to scan the whole collection ({ $natural: 1 })
 * and once with the planner's choice (our indexes), and prints the executionStats side by side.
 *
 *   npm run seed && npm run db:explain
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/lib/db.js';
import { Product } from '../src/modules/products/product.model.js';
import { buildProductFilter, buildSort } from '../src/modules/products/product.service.js';
import { ListProductsQuery } from '../src/modules/products/product.schema.js';

interface Stats {
  executionTimeMillis: number;
  totalDocsExamined: number;
  totalKeysExamined: number;
  nReturned: number;
}
interface Plan {
  stage?: string;
  indexName?: string;
  inputStage?: Plan;
  inputStages?: Plan[];
  queryPlan?: Plan;
}

const stagesOf = (plan?: Plan): string[] =>
  !plan
    ? []
    : [
        plan.indexName ? `${plan.stage}(${plan.indexName})` : plan.stage!,
        ...stagesOf(plan.queryPlan),
        ...stagesOf(plan.inputStage),
        ...(plan.inputStages ?? []).flatMap(stagesOf),
      ].filter(Boolean);

const SCENARIOS: Record<string, Record<string, string>> = {
  'Men, under ₹2000, price low→high': { category: 'Men', maxPrice: '2000', sort: 'price-low-high' },
  'Footwear, most popular': { category: 'Footwear', sort: 'popularity' },
  'Brand = Nike, price high→low': { brands: 'Nike', sort: 'price-high-low' },
  'New arrivals (all)': { sort: 'newest' },
};

async function run(qs: Record<string, string>, forceCollScan: boolean) {
  const q = ListProductsQuery.parse(qs);
  let query = Product.find(buildProductFilter(q)).sort(buildSort(q)).limit(q.limit);
  if (forceCollScan) query = query.hint({ $natural: 1 });
  const result = (await query.explain('executionStats')) as unknown as {
    executionStats: Stats;
    queryPlanner: { winningPlan: Plan };
  };
  return {
    stats: result.executionStats,
    stages: stagesOf(result.queryPlanner.winningPlan).reverse().join(' → '),
  };
}

async function main() {
  await connectDatabase(env.MONGODB_URI);
  const total = await Product.estimatedDocumentCount();
  console.log(`\nCollection: ${mongoose.connection.name}.products (${total.toLocaleString()} docs)\n`);

  const rows = [];
  for (const [name, qs] of Object.entries(SCENARIOS)) {
    const before = await run(qs, true);
    const after = await run(qs, false);
    rows.push({
      Query: name,
      'Docs examined (no index)': before.stats.totalDocsExamined,
      'Docs examined (index)': after.stats.totalDocsExamined,
      'Keys examined (index)': after.stats.totalKeysExamined,
      'ms (no index)': before.stats.executionTimeMillis,
      'ms (index)': after.stats.executionTimeMillis,
    });
    console.log(`${name}\n  without index: ${before.stages}\n  with index:    ${after.stages}\n`);
  }
  console.table(rows);
  await disconnectDatabase();
}

main().catch(async err => {
  console.error(err);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
