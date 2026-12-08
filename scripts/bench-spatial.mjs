import { performance } from 'node:perf_hooks';
import { SpatialGrid } from '../src/core/SpatialGrid.ts';

const entityCount = Number(process.env.BENCH_ENTITIES ?? 8000);
const queryCount = Number(process.env.BENCH_QUERIES ?? 1800);
const repetitions = Number(process.env.BENCH_REPETITIONS ?? 5);
let seed = 20261207;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 0x100000000;
};
const colliders = Array.from({ length: entityCount }, (_, id) => ({
  id, x: random() * 6000 - 3000, z: random() * 6000 - 3000,
  hw: 0.5 + random() * 3, hd: 0.5 + random() * 3,
}));
const queries = Array.from({ length: queryCount }, () => ({ x: random() * 6000 - 3000, z: random() * 6000 - 3000 }));
const grid = new SpatialGrid(32);
for (const collider of colliders) grid.insert(collider);
const intersects = (collider, x, z) => Math.abs(x - collider.x) < collider.hw + 1 && Math.abs(z - collider.z) < collider.hd + 1;

function linearRun() {
  let candidates = 0;
  let hits = 0;
  const start = performance.now();
  for (const query of queries) {
    let hit = false;
    for (const collider of colliders) {
      candidates++;
      if (intersects(collider, query.x, query.z)) { hit = true; break; }
    }
    if (hit) hits++;
  }
  return { ms: performance.now() - start, candidates, hits };
}
function gridRun() {
  let candidates = 0;
  let hits = 0;
  const start = performance.now();
  for (const query of queries) {
    const hit = grid.forEachNear(query.x, query.z, 1, collider => {
      candidates++;
      return intersects(collider, query.x, query.z);
    });
    if (hit) hits++;
  }
  return { ms: performance.now() - start, candidates, hits };
}
const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
linearRun(); gridRun(); // warm up JIT before sampling
const linear = Array.from({ length: repetitions }, linearRun);
const broadphase = Array.from({ length: repetitions }, gridRun);
if (linear.some((sample, index) => sample.hits !== broadphase[index].hits)) throw new Error('Broadphase collision mismatch');
const linearMs = median(linear.map(sample => sample.ms));
const gridMs = median(broadphase.map(sample => sample.ms));
console.log(JSON.stringify({ entityCount, queryCount, repetitions, linearMedianMs: +linearMs.toFixed(2), gridMedianMs: +gridMs.toFixed(2), speedup: +(linearMs / gridMs).toFixed(2), linearCandidates: linear[0].candidates, gridCandidates: broadphase[0].candidates, hits: broadphase[0].hits }, null, 2));
