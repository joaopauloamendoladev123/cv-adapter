// Servidor falso da API, só para validar a fiação do runner sem gastar (oráculo: devolve o CV original).
import http from 'node:http';
const mode = process.argv[2] || 'oracle'; // oracle | invent
http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    const b = JSON.parse(body);
    const usage = { input_tokens: 5000, output_tokens: 3000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
    if (b.stream) {
      const payload = JSON.parse(b.messages[0].content);
      const cv = structuredClone(payload.cv);
      if (mode === 'invent') { cv.work.push({ company: 'Google', position: 'Staff Engineer', startDate: '2010-01', highlights: ['Liderei 500 pessoas'] }); }
      cv.basics.summary = (cv.basics.summary || '') + ' ' + (payload.keywords ?? payload.job.description.split(/\s+/)).slice(0, 5).join(' ');
      const text = JSON.stringify({ cv, notes: [] });
      const ev = [
        { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: b.model, content: [], stop_reason: null, stop_sequence: null, usage } },
        { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
        { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
        { type: 'content_block_stop', index: 0 },
        { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 3000 } },
        { type: 'message_stop' }];
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end(ev.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''));
    } else {
      const verdict = mode === 'invent' ? { invented: [{ claim: 'Google', reason: 'não existe' }], language_issues: [], verdict: 'invented' } : { invented: [], language_issues: [], verdict: 'ok' };
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: 'j', type: 'message', role: 'assistant', model: b.model, content: [{ type: 'text', text: JSON.stringify(verdict) }], stop_reason: 'end_turn', stop_sequence: null, usage }));
    }
  });
}).listen(8787);
