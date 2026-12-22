/**
 * Copies the font files the designer offers from the @fontsource packages into public/fonts/
 * (with their licences), so the app ships its own copies. Run after changing the list in
 * src/lib/design/fonts.ts, then commit the result.   npm run fonts:sync
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { FONT_FAMILIES, FONT_SUBSETS } from '../src/lib/design/fonts';

const out = path.resolve('public/fonts');
mkdirSync(path.join(out, 'licenses'), { recursive: true });
let copied = 0;
for (const family of FONT_FAMILIES) {
  const pkgDir = path.resolve('node_modules/@fontsource', family.pkg);
  copyFileSync(path.join(pkgDir, 'LICENSE'), path.join(out, 'licenses', `${family.pkg}-${family.licence}.txt`));
  for (const weight of family.weights) {
    for (const subset of FONT_SUBSETS) {
      const from = path.join(pkgDir, 'files', `${family.pkg}-${subset}-${weight}-normal.woff`);
      if (!existsSync(from)) throw new Error(`Missing ${from}`);
      copyFileSync(from, path.join(out, `${family.pkg}-${subset}-${weight}.woff`));
      copied++;
    }
  }
}
console.log(`Copied ${copied} font files and ${FONT_FAMILIES.length} licences to public/fonts/.`);
