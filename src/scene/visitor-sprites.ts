type Crop = readonly [left: number, top: number, width: number, height: number];
export const visitorMotions = ['walk', 'idle'] as const;
type Motion = typeof visitorMotions[number];

export const visitorAtlases: Record<Motion, { url: string; frames: readonly (readonly Crop[])[] }> = {
  walk: {
    url: new URL('../assets/visitors/visitors.png', import.meta.url).href,
    frames: [
      [[164, 102, 184, 364], [680, 102, 166, 366]],
      [[164, 600, 184, 370], [676, 600, 168, 376]],
      [[168, 1110, 180, 384], [680, 1110, 168, 386]]
    ]
  },
  idle: {
    url: new URL('../assets/visitors/visitors-idle.png', import.meta.url).href,
    frames: [
      [[176, 100, 168, 362], [688, 100, 168, 362]],
      [[180, 596, 160, 376], [692, 596, 160, 376]],
      [[180, 1108, 160, 378], [692, 1108, 160, 378]]
    ]
  }
};

export function visitorAnimation(motion: Motion, style: number) {
  return `visitor-${motion}-${style}`;
}

export function visitorKey(motion: Motion, style: number, step: number) {
  return `${visitorAnimation(motion, style)}-${step}`;
}
