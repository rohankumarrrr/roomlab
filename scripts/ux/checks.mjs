import { tally } from '../tally.mjs';
import { pace } from './pace.mjs';
import { sidewaysRows } from './rows.mjs';
import { sweep } from './sweep.mjs';
import { theWindow } from './window.mjs';

export default async ({ openPage, toolsFor, log }) => {
  const window = tally('window'), rows = tally('rows'), speed = tally('pace'), stopped = [], late = name => e => { stopped.push(name); log(`FAIL ${name} stopped: ${e.message.split('\n')[0]}`); };
  const parts = [theWindow(openPage, toolsFor, window).catch(late('window')), sidewaysRows(openPage, toolsFor, rows).catch(late('rows'))], swept = await sweep(openPage, log, [Promise.resolve(), ...parts]);
  await pace(openPage, speed).catch(late('pace'));
  const failed = [window, rows, speed].reduce((n, c) => n + c.failed.length, 0);
  log(`${window.ran + rows.ran + speed.ran} checks, ${failed} failed. ${swept.looked} states looked at (${swept.states} in ${swept.ways} ways), ${swept.problems} problems, ${swept.stuck} not reached.`);
  if (failed || stopped.length || swept.problems || swept.stuck) throw new Error('not everything held');
};
