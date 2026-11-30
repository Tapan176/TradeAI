'use strict';
// NVIDIA NIM support: its own settings select NIM, the general LLM settings stay apart, and a provider that rejects JSON mode still gets an answer.  node test/llm_provider_test.js
const http = require('http'), path = require('path'), assert = require('assert'), { execFile } = require('child_process');
const LLM = path.join(__dirname, '../lab/llm.js');
const run = (env, code) => new Promise((ok, fail) => execFile(process.execPath, ['-e', 'const L=require(' + JSON.stringify(LLM) + ');(async()=>{' + code + '})()'],
  { env: Object.assign({ PATH: process.env.PATH, SystemRoot: process.env.SystemRoot }, env), encoding: 'utf8', timeout: 20000 }, (e, out) => e ? fail(e) : ok(JSON.parse(out.trim().split(String.fromCharCode(10)).pop()))));
(async () => {
  const other = { LLM_API_KEY: 'sk-or-x', LLM_BASE_URL: 'https://openrouter.ai/api/v1', LLM_MODELS: 'anthropic/claude-haiku-5.5', LLM_FALLBACK: 'openai/gpt-oss-120b' };
  const nv = await run(Object.assign({ NVIDIA_API_KEY: 'nvapi-x' }, other), 'console.log(JSON.stringify(L.status()))');
  assert.strictEqual(nv.provider, 'NVIDIA NIM'); assert.strictEqual(nv.base, 'https://integrate.api.nvidia.com/v1');
  assert.ok(nv.models.length === 3 && nv.models.every(m => !/anthropic|openai|:free|openrouter/.test(m)), 'the general LLM settings do not reach NVIDIA: ' + nv.models);
  const or = await run(other, 'console.log(JSON.stringify(L.status()))');
  assert.strictEqual(or.provider, 'OpenRouter'); assert.deepStrictEqual(or.models, ['anthropic/claude-haiku-5.5', 'openai/gpt-oss-120b'], 'without an NVIDIA key nothing changes');

  const seen = [];
  const srv = http.createServer((req, res) => {
    if (req.url.endsWith('/models')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ data: [{ id: 'nvidia/nemotron-3-ultra-550b-a55b' }, { id: 'z-ai/glm-5.3-flash' }] })); }
    let b = ''; req.on('data', d => { b += d; }); req.on('end', () => {
      const j = JSON.parse(b); seen.push(j);
      if (j.response_format) { res.writeHead(400); return res.end(JSON.stringify({ error: { message: 'response_format json_object is not supported by this model' } })); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ model: j.model, choices: [{ message: { content: '<think>hm</think>{"decision":"veto"}' }, finish_reason: 'stop' }], usage: { total_tokens: 10 } }));
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
    const r = await run({ NVIDIA_API_KEY: 'nvapi-x', NVIDIA_BASE_URL: 'http://127.0.0.1:' + srv.address().port, LLM_RPM: '600' },
      'const a=await L.call("C",[{role:"user",content:"q"}],{maxTokens:200});const b=await L.call("C",[{role:"user",content:"q"}],{maxTokens:200});console.log(JSON.stringify([a,b]))');
    assert.ok(r[0].ok && r[0].data.decision === 'veto' && r[1].ok, JSON.stringify(r));
    assert.strictEqual(seen.length, 3, 'one rejected JSON-mode request, then plain requests');
    assert.ok(seen[2].response_format === undefined && seen[2].max_tokens >= 1200 && !seen[2].models, 'NIM request shape');
    // names NVIDIA does not offer are skipped; the rest keep their order; if none is offered the defaults it has are used
    const models = async m => run({ NVIDIA_API_KEY: 'nvapi-x', NVIDIA_BASE_URL: 'http://127.0.0.1:' + srv.address().port, NVIDIA_MODELS: m }, 'await L.discoverCap();console.log(JSON.stringify(L.status().models.slice()))');
    assert.deepStrictEqual(await models('no/such-model,also/missing'), ['nvidia/nemotron-3-ultra-550b-a55b', 'z-ai/glm-5.3-flash']);
    assert.deepStrictEqual(await models('z-ai/glm-5.3-flash,no/such-model'), ['z-ai/glm-5.3-flash']);
    console.log('llm provider checks passed');
  } finally { srv.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
