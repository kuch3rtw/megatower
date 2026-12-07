import type { Graphics } from './scene-art';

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

export function visitorAnimation(motion: VisitorMotion, style: number) {
  return `visitor-${motion}-${style}`;
}

export function visitorKey(motion: VisitorMotion, style: number, step: number) {
  return `${visitorAnimation(motion, style)}-${step}`;
}

export const seatedSpriteHip = 45;
export const interactionMotions = ['sit', 'eat', 'work'] as const;
export type InteractionMotion = typeof interactionMotions[number];
export type VisitorMotion = Motion | InteractionMotion;

// Pose sheets reuse the idle head and clothing. Limbs have their own pixels so the
// seated figure has bent knees and the hands can move without shifting its support.
export function drawInteractionFrame(ctx: CanvasRenderingContext2D, idle: CanvasImageSource,
  width: number, motion: InteractionMotion, style: number, step: number) {
  const centre = Math.floor(width / 2);
  const seated = motion !== 'work';
  const base = seated ? seatedSpriteHip : 59;
  const top = seated ? 7 : 0;
  const torso = seated ? 36 : 35;
  const coats = ['#49636a', '#59304f', '#926322'];
  const pants = ['#37333d', '#302b35', '#454838'];
  const hands = ['#d29b70', '#bf8768', '#e3b089'];
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(centre + x, y, w, h);
  };
  if (!seated) ctx.drawImage(idle, 0, torso, width, 60 - torso, 0, torso, width, 60 - torso);
  if (seated) {
    const thigh = (color: string, points: readonly (readonly [number, number])[]) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      points.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(centre + x, base + y);
        else ctx.lineTo(centre + x, base + y);
      });
      ctx.closePath();
      ctx.fill();
    };
    thigh('#231e29', [[-7, -8], [-1, -8], [12, -3], [14, 1], [10, 4], [-4, 2], [-7, -1]]);
    thigh(pants[style], [[-5, -7], [-1, -7], [11, -2], [12, 0], [9, 2], [-3, 0], [-5, -2]]);
    rect('#27232b', 9, base + 2, 4, 7);
    rect('#26232b', 11, base + 7, 5, 3);
    rect('#4e4850', 12, base + 7, 3, 1);
  }
  ctx.drawImage(idle, 0, 0, width, torso, 0, top, width, torso);
  if (motion === 'work') {
    rect('#3d3437', -4, 22, 8, 15);
    rect('#e0d7be', -3, 24, 6, 12);
    rect('#b5a98f', -3, 36, 6, 2);
    rect('#eee5ce', -2, 20, 1, 5);
  }
  const handY = motion === 'eat' ? (step ? 23 : 38) : motion === 'work' ? (step ? 34 : 39) : 39;
  const elbowY = seated ? 35 : 33;
  const handX = motion === 'eat' && step ? 5 : 10;
  ctx.strokeStyle = '#26222a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(centre - 3, elbowY - 5);
  ctx.lineTo(centre + 1, elbowY);
  ctx.lineTo(centre + handX, handY);
  ctx.stroke();
  ctx.strokeStyle = coats[style];
  ctx.lineWidth = 3;
  ctx.stroke();
  rect(hands[style], handX - 1, handY - 1, 3, 3);
  if (motion === 'eat' && step) rect('#d7ba8a', handX + 1, handY - 2, 4, 1);
}

export function drawPerson(g: Graphics, x: number, y: number, coat: number, time: number) {
  const stride = Math.round(Math.sin(time * 0.021));
  g.fillStyle(0x000b1a, 0.5).fillEllipse(x, y, 7, 3);
  g.fillStyle(0x11192d).fillRect(x - 1.6, y - 3, 1.5, 3 + stride).fillRect(x + 0.3, y - 3, 1.5, 3 - stride);
  g.fillStyle(coat).fillRect(x - 2.4, y - 6.8, 4.8, 4);
  g.fillStyle(0xd6ac91).fillRect(x - 1.4, y - 8.6, 2.8, 2.5);
  g.fillStyle(0x1c2440).fillRect(x - 1.7, y - 9.4, 3.4, 1.45);
}
