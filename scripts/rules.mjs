import fs from 'node:fs';
import path from 'node:path';
import { parseSync } from 'rolldown/utils';
import { OWN_NOTES, TIMED_WAITS_KEPT, ownRules } from './own.mjs';

const ROOT = path.resolve(process.argv[2] || '.');
const isFunction = n => n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression';

const OUTSIDE_NOTES = [
  ...OWN_NOTES,
  ['src/three/Engine.tsx', "Three changes to the path tracer's shader", 'three-gpu-pathtracer 0.0.28 source text, patched at run time'],
  ['src/three/baked.ts', 'An instanced mesh as one plain mesh', 'three-gpu-pathtracer reads no instance matrices'],
  ['src/three/baked.ts', 'One plain mesh for each colour, with a back', 'the preview material in a .usdz reads no vertex colours, and three writes no doubleSided'],
  ['src/three/Engine.tsx', "A projector's picture (the galaxy on the ceiling)", "three-gpu-pathtracer ignores a spot light's map"],
  ['src/three/Engine.tsx', "gives off that picture's average colour instead", "three-gpu-pathtracer ignores a spot light's map"],
  ['src/three/Engine.tsx', 'a coloured background would wipe the picture', 'three clears for a Color background even with autoClear off'],
  ['src/three/textures.ts', 'canvas rows run down while v runs up', "three's Texture.flipY"],
  ['src/three/textures.ts', 'roughness lives in the green channel', "three's roughnessMap channel"],
];
const WAIT = path.join('scripts', 'wait.mjs');
const TOOL_DIRECTIVE = /^\s*@ts-expect-error\s+\S/;
const NO_COMMENT = 'Delete this comment, and say it in a name, a type, a test or the commit message. The only comments kept are notes about something outside this repo that it cannot change (OUTSIDE_NOTES in scripts/rules.mjs) and @ts-expect-error with its reason.';
const commentAllowed = (file, text) => TOOL_DIRECTIVE.test(text) || OUTSIDE_NOTES.some(([f, begins]) => f === file && text.trimStart().startsWith(begins));

const RULES = [
  {
    id: 'catalog-lookup',
    applies: file => file !== 'src/model/catalog.ts',
    node(n) {
      if (n.type === 'MemberExpression' && n.object.type === 'Identifier' && n.object.name === 'CATALOG' && /^find/.test(n.property.name || ''))
        return 'Look a catalogue entry up with plainEntry(kind) or entryById(id) from src/model/catalog.ts. The first entry of a kind can be a modelled product: a pasted clock came out as the astronaut projector.';
    },
  },
  {
    id: 'component-in-render',
    applies: file => file.endsWith('.tsx'),
    node(n, parents) {
      const name = n.type === 'FunctionDeclaration' ? n.id?.name : n.type === 'VariableDeclarator' && n.init && isFunction(n.init) ? n.id.name : null;
      if (name && /^[A-Z]/.test(name) && parents.some(isFunction))
        return `Move ${name} to the top level of its file and pass what it reads as props or context, as RoomNum in src/ui/RoomSide.tsx does. Made inside a render it is a new component each time, so React swaps its input mid-edit: the colour picker closed on every pick.`;
    },
  },
  {
    id: 'no-html-in-room',
    applies: file => file.startsWith('src/'),
    node(n) {
      if (n.type === 'ImportSpecifier' && n.imported.name === 'Html') return 'Draw it as an ordinary element, placed each frame through tracked in src/three/InRoom.tsx, as src/ui/Tags.tsx does. drei’s Html mounts its own React root, and one removed while React was drawing threw.';
    },
  },
  {
    id: 'inline-colour',
    applies: file => file.startsWith('src/ui/') && file !== 'src/ui/Sheet.tsx',
    node(n, parents) {
      if (n.type !== 'Literal' || typeof n.value !== 'string' || !/^(#[0-9a-f]{3,8}|rgba?\(.*)$/i.test(n.value)) return;
      if (parents.some(p => p.type === 'JSXAttribute' && p.name.name === 'style')) return 'Give this a class and a colour from :root in src/styles.css. A colour in a style attribute is only for showing something that has that colour, such as a paint swatch.';
    },
  },
  {
    id: 'one-checks-result',
    applies: file => file.startsWith('src/') && !file.startsWith('src/model/'),
    node(n) {
      if (n.type === 'ImportSpecifier' && n.imported.name === 'runChecks') return 'Take the answer from checksOf(room, sc) in src/model/checks.ts, which keeps it for the room and layout it was worked out for. Three parts of the window each ran every check on every pointer move of a drag.';
    },
  },
  {
    id: 'no-shell',
    applies: file => file.startsWith('server/') || file.startsWith('scripts/'),
    node(n) {
      const shell = n.type === 'Property' && (n.key.name || n.key.value) === 'shell';
      const exec = n.type === 'ImportSpecifier' && /^exec(Sync)?$/.test(n.imported.name);
      if (shell || exec) return 'Run a program with execFile and a list of arguments. Through a shell, text from a product page or a design could run as a command.';
    },
  },
  {
    id: 'timed-wait',
    applies: file => file.startsWith('scripts/') && file !== WAIT && !TIMED_WAITS_KEPT.some(([kept]) => kept === file),
    node(n) {
      if (n.type !== 'CallExpression') return;
      const sleeps = n.callee.type === 'Identifier' && n.callee.name === 'setTimeout', waits = n.callee.type === 'MemberExpression' && n.callee.property.name === 'waitForTimeout';
      if (sleeps || waits) return 'Wait for the thing itself with scripts/wait.mjs: until(read, pass) polls what the check expects, drawn(page) waits for the next frame, cameraIs(page, mode) for the Plan, Orbit or Walk camera, opened(page, url) for the app. A check that held W for 200 ms failed on a busy computer with Roomlab working, because no frame was drawn in that time.';
    },
  },
  {
    id: 'vite-bind',
    applies: file => file === 'vite.config.ts',
    program(program) {
      const prop = (obj, k) => obj?.type === 'ObjectExpression' && obj.properties.find(p => p.type === 'Property' && (p.key.name || p.key.value) === k)?.value;
      const cfg = program.body.find(s => s.type === 'ExportDefaultDeclaration')?.declaration;
      const server = prop(cfg?.type === 'CallExpression' ? cfg.arguments[0] : cfg, 'server');
      const host = prop(server, 'host'), strict = prop(server, 'strictPort');
      if (host?.type !== 'Literal' || host.value !== '127.0.0.1' || strict?.type !== 'Literal' || strict.value !== true)
        return "Keep server.host: '127.0.0.1' and server.strictPort: true in vite.config.ts. The server reads and writes files, so only this computer may reach it, and without strictPort Vite can move to another port and leave whatever points at this one answering 502.";
    },
  },
];
RULES.push(...ownRules(ROOT));

function sourceFiles(dir) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full, { recursive: true }).map(f => path.join(dir, f)).filter(f => /\.(ts|tsx|mjs|js|css)$/.test(f)).sort();
}
const FILES = [...['src', 'server', 'scripts'].flatMap(sourceFiles), 'vite.config.ts', 'index.html'].filter(f => fs.existsSync(path.join(ROOT, f)));

function walk(node, parents, visit) {
  visit(node, parents);
  parents.push(node);
  for (const key of Object.keys(node)) {
    const value = node[key];
    for (const child of Array.isArray(value) ? value : [value])
      if (child && typeof child.type === 'string') walk(child, parents, visit);
  }
  parents.pop();
}

const problems = new Set();
for (const file of FILES) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const lineOf = offset => text.slice(0, offset).split('\n').length;
  if (/\.(css|html)$/.test(file)) {
    for (const m of text.matchAll(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g))
      if (!commentAllowed(file, m[0].slice(m[0][0] === '<' ? 4 : 2))) problems.add(`${file}:${lineOf(m.index)}  no-comments  ${NO_COMMENT}`);
    continue;
  }
  const { program, comments, errors } = parseSync(file, text);
  if (errors.length) { problems.add(`${file}: does not parse: ${errors[0].message}`); continue; }
  for (const c of comments)
    if (!commentAllowed(file, c.value)) problems.add(`${file}:${lineOf(c.start)}  no-comments  ${NO_COMMENT}`);
  const rules = RULES.filter(r => r.applies(file));
  const calls = [];
  walk(program, [], (n, parents) => {
    if (n.type === 'CallExpression') calls.push(n);
    for (const rule of rules) {
      const message = rule.node?.(n, parents);
      if (message) problems.add(`${file}:${lineOf(n.start)}  ${rule.id}  ${message}`);
    }
  });
  for (const rule of rules) {
    const message = rule.program?.(program, file, calls);
    if (message) problems.add(`${file}:1  ${rule.id}  ${message}`);
  }
}

const COLOUR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi, PAPER = /\.sheet(?![\w-])|\.chipc|@media print/;
const ORANGE = { from: 12, to: 45, saturation: 0.45 }, WARM_ON_PURPOSE = new Set(['--warmth']);
function rgbOf(colour) {
  if (/^hsl/i.test(colour)) return null;
  if (colour[0] !== '#') return colour.match(/[\d.]+/g).slice(0, 3).map(Number);
  const h = colour.slice(1), wide = h.length > 4, digit = i => (wide ? h.slice(i * 2, i * 2 + 2) : h[i] + h[i]);
  return [0, 1, 2].map(i => parseInt(digit(i), 16));
}
function isOrange(colour) {
  const rgb = rgbOf(colour);
  if (!rgb) return true;
  const [r, g, b] = rgb.map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min, l = (max + min) / 2;
  if (!c) return false;
  const hue = 60 * (max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4), saturation = c / (1 - Math.abs(2 * l - 1));
  return hue >= ORANGE.from && hue <= ORANGE.to && saturation >= ORANGE.saturation;
}
const isShade = colour => { const rgb = rgbOf(colour); return !!rgb && (rgb.every(v => v === 0) || rgb.every(v => v === 255)); };
function declarationsOf(css) {
  const found = [], inside = [], blank = css.replace(/\/\*[\s\S]*?\*\//g, note => note.replace(/[^\n]/g, ' '));
  let from = 0;
  for (const { 0: mark, index } of blank.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\([^()]*\)|[{};]/g)) {
    if (!/^[{};]$/.test(mark)) continue;
    const said = blank.slice(from, index), declaration = said.trim();
    if (mark === '{') inside.push(declaration);
    else if (declaration) found.push({ declaration, at: from + said.indexOf(declaration), inside: [...inside] });
    if (mark === '}') inside.pop();
    from = index + 1;
  }
  return found;
}
function designTokens() {
  const file = 'src/styles.css', css = path.join(ROOT, file);
  if (!fs.existsSync(css)) return;
  const text = fs.readFileSync(css, 'utf8'), say = (at, what) => problems.add(`${file}:${text.slice(0, at).split('\n').length}  design-tokens  ${what}`);
  for (const { declaration, at, inside } of declarationsOf(text)) {
    const colours = declaration.match(COLOUR) || [];
    if (inside.includes(':root')) {
      const name = declaration.match(/^(--[\w-]+)\s*:/)?.[1];
      for (const c of colours) if (isOrange(c) && !WARM_ON_PURPOSE.has(name)) say(at, `${c} is orange, which the interface doesn’t use. Take a colour from :root.`);
    } else if (!inside.some(block => block.split(',').every(s => PAPER.test(s)))) {
      for (const c of colours) if (!isShade(c)) say(at, `${c} belongs in :root as a named colour. Outside it only white and black at some strength may be written out, so one edit changes a colour everywhere.`);
      if (/font-size:\s*[\d.]|font:\s*(?:\d+\s+)?[\d.]+(?:px|rem|em)/.test(declaration)) say(at, 'Use a type size from :root: --big, --title, --body, --small, --tag or --typed. The interface keeps to those.');
    }
  }
  const styled = sourceFiles('src').filter(f => f.endsWith('.tsx')).map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const defined = new Set([...text.matchAll(/(--[\w-]+)\s*:/g), ...styled.matchAll(/'(--[\w-]+)'/g)].map(m => m[1]));
  for (const m of text.matchAll(/var\((--[\w-]+)\)/g)) if (!defined.has(m[1])) say(m.index, `${m[1]} isn’t defined in this file or set by a component, so the browser drops the whole declaration.`);
}
designTokens();

if (problems.size) {
  console.error([...problems].join('\n'));
  console.error(`\n${problems.size} rule${problems.size === 1 ? '' : 's'} broken. AGENTS.md says why each rule exists.`);
  process.exit(1);
}
console.log(`rules: no-comments, design-tokens, ${RULES.map(r => r.id).join(', ')}: all hold`);
