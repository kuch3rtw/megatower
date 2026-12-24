import { mods, type Mod } from '../../entities/shift';

export type Kit = { loadout: Mod[]; armored: boolean };
export type Part = Mod | 'armor';
const key = 'megatower.shift.1.gear';

export function readKit(): Kit {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Array.isArray(saved?.loadout)) {
      return { loadout: mods.filter((m) => saved.loadout.includes(m)), armored: saved.armored === true };
    }
  } catch {}
  return { loadout: [], armored: false };
}

export function saveKit({ loadout, armored }: Kit) {
  try {
    localStorage.setItem(key, JSON.stringify({ loadout, armored }));
    return true;
  } catch {
    return false;
  }
}
export const installed = (kit: Kit, part: Part) =>
  part === 'armor' ? kit.armored : kit.loadout.includes(part);
export function togglePart(kit: Kit, part: Part) {
  if (part === 'armor') kit.armored = !kit.armored;
  else kit.loadout = mods.filter((m) => (m === part ? !kit.loadout.includes(m) : kit.loadout.includes(m)));
}
