import { readFileSync } from 'node:fs';

const pilots = JSON.parse(readFileSync(new URL('../governance/SYNTHETIC_PILOTS.json', import.meta.url), 'utf8'));
const sourceKeys = new Set();

for (const [feature, pilot] of Object.entries(pilots)) {
  const sourceKey = `${pilot.repository.toLowerCase()}/${pilot.branch}`;
  if (!/^[a-z][a-z0-9-]+$/.test(feature) ||
      !/^appsworld2027\/[A-Za-z0-9_.-]+$/.test(pilot.repository) ||
      !/^(?:pilot\/|chatgpt-|Gemini-|Claude-)[A-Za-z0-9-]+$/.test(pilot.branch) ||
      !/^[a-f0-9]{40}$/.test(pilot.commit) ||
      !Array.isArray(pilot.baseline) || !pilot.baseline.length ||
      !pilot.baseline.every(path => /^tests\/[a-zA-Z0-9.-]+\.test\.ts$/.test(path)) ||
      sourceKeys.has(sourceKey)) {
    throw new Error(`Invalid or shared synthetic pilot source: ${feature}`);
  }
  sourceKeys.add(sourceKey);
}

const [feature, expectedCommit] = process.argv.slice(2);
if (feature === 'all') {
  console.log(JSON.stringify(Object.keys(pilots)));
} else {
  if (!Object.hasOwn(pilots, feature)) throw new Error('Unknown synthetic pilot feature');
  const pilot = pilots[feature];
  if (expectedCommit !== undefined && pilot.commit !== expectedCommit) {
    throw new Error('Requested commit does not match the registered pilot source');
  }
  console.log(JSON.stringify(pilot));
}
