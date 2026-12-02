import {readFile, mkdir, writeFile} from 'node:fs/promises';

const input = process.argv[2] ?? 'evidence/agent-status.json';
const output = process.argv[3] ?? 'evidence/agent-dashboard.html';
let data;
let sourceState = 'Reported records only';
try {
  data = JSON.parse(await readFile(input, 'utf8'));
  if (!Array.isArray(data?.agents) || data.agents.some(a => !a || typeof a !== 'object' || typeof a.role !== 'string')) throw Error('Invalid agent-status source');
} catch {
  data = {generatedAt: null, agents: []};
  sourceState = 'Unavailable — source missing or invalid';
}
const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const rows = data.agents.map(a => `<tr><td>${esc(a.role)}</td><td><span class="reported">Reported: ${esc(a.status ?? 'unknown')}</span></td><td>${esc(a.task ?? '—')}</td><td>${esc(a.featureId ?? '—')}</td><td>${esc(a.testId ?? '—')}</td><td>${esc(a.sessionId ?? '—')}</td><td>${esc(a.responseId ?? '—')}</td><td>${esc(a.evidence ?? '—')}</td></tr>`).join('');
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>AppsWorld AI Agent Dashboard</title><style>body{font:15px system-ui;background:#0d1117;color:#e6edf3;margin:2rem}h1{color:#58a6ff}table{border-collapse:collapse;width:100%;background:#161b22}th,td{border:1px solid #30363d;padding:.65rem;text-align:left}th{background:#21262d}.running{color:#3fb950}.configured{color:#58a6ff}.blocked{color:#f85149}.idle{color:#8b949e}.pending{color:#d29922}small{color:#8b949e}</style></head><body><h1>AppsWorld AI Organization — Agent Dashboard</h1><p><small>Generated ${esc(new Date().toISOString())}. Source timestamp: ${esc(data.generatedAt ?? 'Unavailable')}. ${esc(sourceState)}; no live worker activity is independently verified by this report.</small></p><table><thead><tr><th>Role</th><th>Reported status</th><th>Task</th><th>Feature ID</th><th>Test ID</th><th>Session ID</th><th>Response ID</th><th>Reported evidence</th></tr></thead><tbody>${rows || '<tr><td colspan="8">No execution records available in the supplied source; actual worker state unknown.</td></tr>'}</tbody></table></body></html>`;
await mkdir(output.split('/').slice(0,-1).join('/') || '.', {recursive:true});
await writeFile(output, html);

