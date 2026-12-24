import { execFile } from 'node:child_process';
import path from 'node:path';

const MODELS = ['saving', 'shell', 'place', 'fix', 'server'], quick = process.argv.slice(2).filter(a => a === '--quick');
const run = name => new Promise(done => execFile(process.execPath, [path.join('scripts', 'models', `${name}.mjs`), ...quick], { maxBuffer: 16 * 1024 * 1024 }, (err, out, wrong) => done({ failed: !!err, text: `${out}${wrong}`.trim(), name })));
const ran = await Promise.all(MODELS.map(run));
for (const { failed, text, name } of ran) console.log(failed ? `FAIL ${name}\n${text}` : text.split('\n').filter(l => /^\w+ model: /.test(l)).join('\n'));
if (ran.some(r => r.failed)) process.exit(1);
