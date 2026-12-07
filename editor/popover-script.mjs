import { readFile } from 'node:fs/promises';

/** Serve the shared browser action as a classic script for Decap's defer chain. */
export async function editorPopoverScript() {
  const source = await readFile(new URL(import.meta.resolve('@electionsutah/design-system/anchored-popover')), 'utf8');
  const script = source.replace('export function anchoredPopover', 'function anchoredPopover');
  if (/^\s*(?:import|export)\s/m.test(script)) throw new Error('Popover browser action must be a classic script.');
  return `${script}\nwindow.elutAnchoredPopover = anchoredPopover;`;
}
