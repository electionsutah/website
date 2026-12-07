// Compatibility check: the design system owns generation; this website consumes its palette.
import { readFile } from 'node:fs/promises';
import { designColors } from '@electionsutah/design-system/tokens';
const source = await readFile('src/lib/design-tokens.ts', 'utf8');
if (!/export\s*\{\s*designColors\s*\}\s*from\s*['"]@electionsutah\/design-system\/tokens['"]/.test(source)) throw new Error('Use the shared designColors re-export; do not generate a local palette.');
console.log(`Using ${Object.keys(designColors).length} shared colors. Edit tokens and regenerate exports in the design-system repository.`);
