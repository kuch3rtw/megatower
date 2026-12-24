export const element = (id: string) => document.getElementById(id) as HTMLButtonElement;

export function visible(id: string, on: boolean) {
  const el = element(id);
  if (el.hidden === on) el.hidden = !on;
}
