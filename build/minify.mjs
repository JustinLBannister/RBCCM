/* =========================================================================
   Minify a component's stylesheet and script for upload.

     npm run minify -- rbccm-hero rbccm-video-poster

   For each component folder named, writes minified copies of its
   <component>.css and <component>.js (whichever exist) to
   <component>/upload/, under the same file names the site uses. The
   readable files in the component folder stay the source: edit those,
   then run this again and upload the copies from upload/.
   ========================================================================= */
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const names = process.argv.slice(2);
if (!names.length) {
  console.error('Name at least one component folder, e.g. npm run minify -- rbccm-hero');
  process.exit(1);
}

let failed = false;
for (const name of names) {
  const dir = path.join(root, name);
  let wrote = 0;
  for (const ext of ['css', 'js']) {
    const src = path.join(dir, `${name}.${ext}`);
    try { await access(src); } catch { continue; }
    const code = await readFile(src, 'utf8');
    try {
      const out = await transform(code, { loader: ext, minify: true, charset: 'ascii', legalComments: 'none' });
      await mkdir(path.join(dir, 'upload'), { recursive: true });
      const dest = path.join(dir, 'upload', `${name}.${ext}`);
      await writeFile(dest, out.code);
      console.log(`${path.relative(root, dest)}  ${code.length} -> ${out.code.length} bytes`);
      wrote++;
    } catch (e) {
      failed = true;
      console.error(`${name}.${ext}: ${(e.errors && e.errors[0] && e.errors[0].text) || e.message}`);
    }
  }
  if (!wrote && !failed) { failed = true; console.error(`${name}: no ${name}.css or ${name}.js found`); }
}
process.exit(failed ? 1 : 0);
