import { execFile } from 'node:child_process';
import path from 'node:path';
import { OWN_MODELS } from '../own.mjs';

const MODELS = ['saving', 'opening', 'opens', 'shell', 'place', 'fix', 'list', 'edits', 'cables', 'server', 'sizes', 'names', ...OWN_MODELS], SAVING_PARTS = 4, quick = process.argv.slice(2).filter(a => a === '--quick');
const jobs = MODELS.flatMap(name => (name === 'saving' ? Array.from({ length: SAVING_PARTS }, (_, k) => [name, `--part=${k}/${SAVING_PARTS}`]) : [[name]]));
const run = ([name, ...part]) => new Promise(done => execFile(process.execPath, [path.join('scripts', 'models', `${name}.mjs`), ...quick, ...part], { maxBuffer: 16 * 1024 * 1024 }, (err, out, wrong) => done({ failed: !!err, text: `${out}${wrong}`.trim(), name })));
const ran = await Promise.all(jobs.map(run));
for (const { failed, text, name } of ran) console.log(failed ? `FAIL ${name}\n${text}` : text.split('\n').filter(l => /^\w+ model: /.test(l)).join('\n'));
if (ran.some(r => r.failed)) process.exit(1);
