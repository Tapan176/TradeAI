'use strict';
// NVIDIA NIM support: an nvapi- key selects NIM, and a provider that rejects JSON mode still gets an answer.  node test/llm_provider_test.js
const http = require('http'), path = require('path'), assert = require('assert'), { execFile } = require('child_process');
const LLM = path.join(__dirname, '../lab/llm.js');
const run = (env, code) => new Promise((ok, fail) => execFile(process.execPath, ['-e', 'const L=require(' + JSON.stringify(LLM) + ');(async()=>{' + code + '})()'],
  { env: Object.assign({ PATH: process.env.PATH, SystemRoot: process.env.SystemRoot }, env), encoding: 'utf8', timeout: 20000 }, (e, out) => e ? fail(e) : ok(JSON.parse(out))));
(async () => {
  const nv = await run({ LLM_API_KEY: 'nvapi-x', LLM_BASE_URL: 'https://openrouter.ai/api/v1' }, 'console.log(JSON.stringify(L.status()))');
  assert.strictEqual(nv.base, 'https://integrate.api.nvidia.com/v1', 'an NVIDIA key goes to NVIDIA even if the old base URL is still set');
  assert.ok(nv.models.length && nv.models.every(m => !/:free|openrouter/.test(m)), 'NIM model names');
  const or = await run({ LLM_API_KEY: 'sk-or-x' }, 'console.log(JSON.stringify(L.status()))');
  assert.strictEqual(or.provider, 'OpenRouter');

  const seen = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', d => { b += d; }); req.on('end', () => {
      const j = JSON.parse(b); seen.push(j);
      if (j.response_format) { res.writeHead(400); return res.end(JSON.stringify({ error: { message: 'response_format json_object is not supported by this model' } })); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ model: j.model, choices: [{ message: { content: '<think>hm</think>{"decision":"veto"}' }, finish_reason: 'stop' }], usage: { total_tokens: 10 } }));
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
    const r = await run({ LLM_API_KEY: 'nvapi-x', LLM_BASE_URL: 'http://127.0.0.1:' + srv.address().port, LLM_RPM: '600' },
      'const a=await L.call("C",[{role:"user",content:"q"}],{maxTokens:200});const b=await L.call("C",[{role:"user",content:"q"}],{maxTokens:200});console.log(JSON.stringify([a,b]))');
    assert.ok(r[0].ok && r[0].data.decision === 'veto' && r[1].ok, JSON.stringify(r));
    assert.strictEqual(seen.length, 3, 'one rejected JSON-mode request, then plain requests');
    assert.ok(seen[2].response_format === undefined && seen[2].max_tokens >= 1200 && !seen[2].models, 'NIM request shape');
    console.log('llm provider checks passed');
  } finally { srv.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
