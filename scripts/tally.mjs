export function tally(where) {
  let ran = 0;
  const failed = [];
  return {
    failed,
    get ran() { return ran; },
    expect(name, pass, saw) {
      ran++;
      if (!pass) failed.push(name);
      console.log(`${pass ? 'ok  ' : 'FAIL'} ${where}: ${name}${saw !== undefined && (!pass || saw) ? ` (${typeof saw === 'string' ? saw : JSON.stringify(saw)})` : ''}`);
    },
  };
}
