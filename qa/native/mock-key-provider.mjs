import http from 'node:http';
import { appendFileSync, writeFileSync } from 'node:fs';

const key = process.env.INTRO_QA_KEY;
const events = process.env.INTRO_QA_EVENTS;
const ready = process.env.INTRO_QA_READY;
if (!key?.startsWith('fixture-') || !events || !ready) throw Error('Missing fixture setup');
let accepted = 0;
const server = http.createServer((req, res) => {
	// Never log header values, prompts, keys, or response details.
	const send = (status, body) => {
		res.writeHead(status, { 'Content-Type': 'application/json' });
		res.end(JSON.stringify(body));
	};
	if (
		req.method !== 'POST' ||
		req.url !== '/v1/chat/completions' ||
		req.headers.authorization !== 'Bearer ' + key
	) {
		req.resume();
		return send(401, { error: { message: 'Fixture request rejected' } });
	}
	let data = '';
	req.on('data', (chunk) => {
		data += chunk;
		if (data.length > 1024 * 1024) req.destroy();
	});
	req.on('end', () => {
		try {
			if (JSON.parse(data).model !== 'fixture-model') throw Error('Unexpected model');
		} catch {
			return send(400, { error: { message: 'Fixture request rejected' } });
		}
		accepted++;
		appendFileSync(events, 'accepted\n');
		// First request is the setup ping. Subsequent authenticated request(s)
		// deliberately fail to prove restored auth without replacing a draft.
		if (accepted === 1) {
			return send(200, { choices: [{ message: { content: '{"ok":true}' } }] });
		}
		return send(422, { error: { message: 'Fixture intentionally rejects drafting' } });
	});
});
server.listen(0, '127.0.0.1', () => writeFileSync(ready, String(server.address().port)));
