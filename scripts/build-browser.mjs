// A browser-module build is useful when the npm registry is unreachable.
// React and Firebase are loaded from pinned CDN modules using an import map.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const ts = (await import(process.env.SUNOSAATHI_TYPESCRIPT ? pathToFileURL(process.env.SUNOSAATHI_TYPESCRIPT).href : 'typescript')).default;
const { compile } = await import(process.env.SUNOSAATHI_TAILWIND ? pathToFileURL(process.env.SUNOSAATHI_TAILWIND).href : 'tailwindcss');
const root = process.cwd();
const env = {};
for (const filename of ['.env', '.env.local']) {
  try {
    const content = await fs.readFile(filename, 'utf8');
    for (const line of content.split('\n')) {
      const match = line.match(/^(VITE_[A-Z_]+)\s*=\s*(.*)$/);
      if (match) env[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
}
for (const [key, value] of Object.entries(process.env)) if (key.startsWith('VITE_')) env[key] = value;
const versions = {
  react: 'react@19.0.0', 'react-dom/client': 'react-dom@19.0.0/client?external=react',
  'react/jsx-runtime': 'react@19.0.0/jsx-runtime',
  'qrcode.react': 'qrcode.react@4.2.0?external=react',
  'lucide-react': 'lucide-react@0.468.0?external=react', 'idb-keyval': 'idb-keyval@6.2.1',
  'firebase/app': 'firebase@11.0.2/app', 'firebase/auth': 'firebase@11.0.2/auth',
  'firebase/database': 'firebase@11.0.2/database', 'firebase/functions': 'firebase@11.0.2/functions'
};
const imports = Object.fromEntries(Object.entries(versions).map(([name, specifier]) => [name, `https://esm.sh/${specifier}`]));
await fs.mkdir('dist/src', { recursive: true });
await fs.mkdir('dist/shared', { recursive: true });
await fs.mkdir('dist/functions/shared', { recursive: true });
for (const filename of ['src/main.tsx', 'src/api.ts']) {
  let source = await fs.readFile(filename, 'utf8');
  source = source.replace("import './style.css';", '').replace(/from '\.\/api'/g, "from './api.js'");
  source = source.replace('(import.meta as any).env', JSON.stringify(env));
  const result = ts.transpileModule(source, { fileName: filename, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } });
  if (result.diagnostics?.length) throw new Error(ts.formatDiagnosticsWithColorAndContext(result.diagnostics, { getCurrentDirectory: () => root, getCanonicalFileName: file => file, getNewLine: () => '\n' }));
  await fs.writeFile(`dist/${filename.replace(/\.tsx?$/, '.js')}`, result.outputText);
}
for (const filename of ['shared/review.mjs', 'shared/validation.mjs', 'functions/shared/validation.mjs']) await fs.copyFile(filename, `dist/${filename}`);
let css = await fs.readFile('src/style.css', 'utf8');
const tailwindRoot = process.env.SUNOSAATHI_TAILWIND_ROOT || path.dirname(import.meta.resolve('tailwindcss').replace('file://', '')).replace(/\/dist$/, '');
const compiled = await compile(css, { base: root, loadStylesheet: async id => ({ base: tailwindRoot, content: await fs.readFile(path.join(tailwindRoot, id === 'tailwindcss' ? 'index.css' : id), 'utf8') }) });
await fs.writeFile('dist/style.css', compiled.build([]));
let html = await fs.readFile('index.html', 'utf8');
html = html.replace('</head>', `<link rel="stylesheet" href="/style.css"/><script type="importmap">${JSON.stringify({ imports })}</script></head>`).replace('/src/main.tsx', '/src/main.js');
await fs.writeFile('dist/index.html', html);
console.log('Browser-module build created in dist. Runtime dependencies require access to esm.sh.');
console.log(env.VITE_FIREBASE_PROJECT_ID ? 'Firebase configuration included.' : 'Firebase configuration is absent. Live sessions require configuration.');
