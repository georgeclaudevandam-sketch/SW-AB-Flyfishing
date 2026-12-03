// Check that creeks with no fish records are drawn and can be tapped for their regulations.
// Usage: node tests/streams-check.js http://localhost:8000/
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const url = process.argv[2] || 'http://localhost:8000/';
  const regs = JSON.parse(fs.readFileSync('data/regs/regs.json'));
  const idx = new Set(JSON.parse(fs.readFileSync('data/water/index.json')).items.map(i => i.id));
  const LIST = regs.list;
  // Pick unnamed creeks: tributaries of the James River (ES2), of the Highwood (ES1), and one with only a zone default.
  const want = [['James River', 'ES2'], ['Highwood River', 'ES1'], [null, 'ES1']];
  const picks = [];
  const chunks = fs.readdirSync('data/water').filter(f => f.startsWith('c_'));
  const feat = {};
  for (const c of chunks) for (const f of JSON.parse(fs.readFileSync('data/water/' + c))) if (f.k === 's' && !idx.has(f.id) && !f.n && f.r && f.r.length) feat[f.id] = f;
  for (const [nm, z] of want) {
    const li = nm ? LIST.findIndex(L => L.name === nm && L.zone === z) : -1;
    for (const [id, w] of Object.entries(regs.w)) {
      if (!feat[id] || w[0] !== z) continue;
      if (nm ? (w[3] || []).includes(li) : !w[1]) { picks.push([nm || 'zone default', z, id]); break; }
    }
  }
  console.log('stream entries in regs.json:', Object.keys(regs.w).filter(k => k[0] === 's').length, ' size MB', (fs.statSync('data/regs/regs.json').size / 1e6).toFixed(2));
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const log = []; p.on('pageerror', e => log.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') log.push(m.text()); });
  await p.goto(url); await p.waitForTimeout(5000);
  for (const [what, z, id] of picks) {
    const f = feat[id], r = f.r[0], g = r.g.reduce((a, c) => c.length > a.length ? c : a), m = g[Math.floor(g.length / 2)];
    await p.evaluate(([lat, lon]) => window.__map.setView([lat, lon], 15, { animate: false }), [m[1], m[0]]);
    await p.waitForTimeout(4000);
    const pt = await p.evaluate(([lat, lon]) => { const q = window.__map.latLngToContainerPoint([lat, lon]); const r = document.getElementById('map').getBoundingClientRect(); return [q.x + r.left, q.y + r.top]; }, [m[1], m[0]]);
    await p.mouse.click(pt[0], pt[1]); await p.waitForTimeout(1500);
    const det = await p.$eval('#tab-detail', e => e.innerText.slice(0, 900)).catch(() => '(no detail)');
    console.log(`=== ${what} (${z}) creek ${id} at ${m[1].toFixed(4)}, ${m[0].toFixed(4)}\n${det}\n`);
    await p.screenshot({ path: `streams-check-${id}.png` });
  }
  console.log(log.join('\n') || 'no page errors');
  await b.close();
})();
