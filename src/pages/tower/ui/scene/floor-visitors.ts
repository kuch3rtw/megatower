import Phaser from 'phaser';
import {
  chooseVisit, counterSlots, demoBooth, floorHeight, groupCounter, groupRooms, roomFurniture, sameVisitRoute,
  SlotReservations, type Game, type InteractionSlot, type Shop, type Visit
} from '../../../../entities/tower';
import type { FloorRenderer } from './floor-renderer';
import { occupiedLayer } from './interior-layers';
import labelStyles from './labels.module.less';
import { roomPoint } from './room-projection';
import { groundAt, iso, type Point } from './scene-art';
import { activities, people, sceneryDepth } from './scene-config';
import { occlusion } from './scene-depth';
import type { SceneLabel, SceneSession, Visitor, VisitorVisual } from './scene-types';
import {
  drawInteractionFrame, drawPerson, interactionMotions, seatedSpriteHip, visitorAnimation, visitorAtlases,
  visitorKey, visitorMotions
} from './visitor-sprites';

export class FloorVisitors {
  private displayedShift: SceneSession['shift'] = null;
  private readonly reservations = new SlotReservations();
  private readonly visitors = new Map<number, Visitor>();
  private readonly routes = new WeakMap<VisitorVisual['actor'], Phaser.Tweens.Tween>();
  private readonly labels = new Set<SceneLabel>();
  private readonly labelOrigin = new Phaser.Math.Vector2();
  private previewVisitors: VisitorVisual[] = [];
  private arrivalAt = 0;
  private visitorSequence = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly floor: Pick<FloorRenderer, 'getScenery' | 'furnitureForSlot'>,
    private readonly getSession: () => Pick<SceneSession, 'run' | 'running' | 'completeVisit' | 'sandbox'>,
    private readonly labelLayer: HTMLElement,
    private readonly showLabels: () => boolean
  ) {
    const camera = scene.cameras.main;
    camera.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.positionLabels, this);
    scene.events.once('shutdown', () => {
      camera.off(Phaser.Cameras.Scene2D.Events.POST_RENDER, this.positionLabels, this);
      this.labels.forEach(label => label.element.remove());
      this.labels.clear();
      this.visitors.clear();
      this.reservations.clear();
      this.previewVisitors = [];
    });
  }

  prepareSprites() {
    for (const motion of visitorMotions) {
      const sourceKey = `visitor-atlas-${motion}`;
      if (!this.scene.textures.exists(sourceKey)) {
        continue;
      }
      const source = this.scene.textures.get(sourceKey).getSourceImage();
      if (!(source instanceof HTMLImageElement)) {
        continue;
      }
      visitorAtlases[motion].frames.forEach((frames, style) => {
        const key = visitorAnimation(motion, style);
        const animationFrames = frames.flatMap(([left, top, width, height], step) => {
          const frameKey = visitorKey(motion, style, step);
          if (!this.scene.textures.exists(frameKey)) {
            const texture = this.scene.textures.createCanvas(frameKey, Math.round(width * 60 / height), 60);
            if (!texture) {
              return [];
            }
            const context = texture.getContext();
            context.imageSmoothingQuality = 'high';
            context.drawImage(source, left, top, width, height, 0, 0, texture.width, texture.height);
            texture.refresh().setFilter(Phaser.Textures.FilterMode.LINEAR);
          }
          return [{ key: frameKey, duration: motion === 'idle' && step === 0 ? 760 : 0 }];
        });
        if (animationFrames.length && !this.scene.anims.exists(key)) {
          this.scene.anims.create({
            key, frames: animationFrames, frameRate: 1000 / (motion === 'walk' ? 195 : 120), repeat: -1
          });
        }
      });
    }
    for (const [style, frames] of visitorAtlases.idle.frames.entries()) {
      if (!this.scene.textures.exists(visitorKey('idle', style, 0))) continue;
      for (const motion of interactionMotions) {
        const key = visitorAnimation(motion, style);
        if (this.scene.anims.exists(key)) continue;
        const animationFrames = (motion === 'sit' ? [0] : [0, 1]).flatMap(step => {
          const idle = this.scene.textures.get(visitorKey('idle', style, step % frames.length)).getSourceImage();
          if (!(idle instanceof HTMLCanvasElement)) return [];
          const frameKey = visitorKey(motion, style, step);
          const texture = this.scene.textures.createCanvas(frameKey, idle.width + 4, 60);
          if (!texture) return [];
          const context = texture.getContext();
          context.imageSmoothingEnabled = false;
          context.translate(2, 0);
          drawInteractionFrame(context, idle, idle.width, motion, style, step);
          texture.refresh().setFilter(Phaser.Textures.FilterMode.NEAREST);
          return [{ key: frameKey }];
        });
        if (animationFrames.length) {
          this.scene.anims.create({ key, frames: animationFrames, frameRate: motion === 'work' ? 4 : 2, repeat: motion === 'sit' ? 0 : -1 });
        }
      }
    }
  }

  syncShift(shift: SceneSession['shift']) {
    if (shift === this.displayedShift) return false;
    for (const [sequence, ticket] of this.visitors) {
      if (!shift?.visits.some(visit => sameVisitRoute(ticket.visit, visit))) {
        this.visitors.delete(sequence);
        this.reservations.release(sequence);
        this.routes.get(ticket.actor)?.remove();
        this.scene.tweens.killTweensOf(ticket.actor);
        if (ticket.label) this.removeLabel(ticket.label);
        ticket.prop?.destroy();
        const nextVisit = shift?.visits.find(visit => visit.slot.id === ticket.visit.slot.id);
        const safe = nextVisit?.path.at(-1) ?? shift?.entry.outside ?? this.displayedShift?.entry.outside;
        if (safe && ticket.actor.visible) {
          const point = iso(safe.x, safe.y, floorHeight);
          ticket.actor.setPosition(point.x, point.y);
          const body = ticket.actor.getAt<Phaser.GameObjects.Sprite>(1);
          if (body instanceof Phaser.GameObjects.Sprite) {
            body.stop().setY(0).setTexture(visitorKey('idle', ticket.style, 0));
          }
          this.scene.tweens.add({ targets: ticket.actor, alpha: 0, duration: 160, onComplete: () => ticket.actor.destroy() });
        } else {
          ticket.actor.destroy();
        }
      }
    }
    this.displayedShift = shift;
    return true;
  }

  update(time: number, game: Game, shift: SceneSession['shift'], visible: boolean, paused: boolean) {
    if (!paused) this.updateVisits(time, game, shift);
    for (const { actor, prop } of this.visitors.values()) {
      actor.setVisible(visible);
      prop?.setVisible(visible);
    }
  }

  renderPreview(shops: Shop[], layout: SceneSession['shift'], preview: boolean, showRamenWorker: boolean, artPreview: boolean) {
    this.previewVisitors.forEach(visitor => {
      this.routes.get(visitor.actor)?.remove();
      this.scene.tweens.killTweensOf(visitor.actor);
      visitor.actor.destroy();
    });
    this.previewVisitors = [];
    if (!preview && showRamenWorker) {
      const kitchen = groupRooms(shops).find(group => group[0].kind === 0);
      if (kitchen) {
        const { shop, placement } = groupCounter(kitchen);
        const worker = counterSlots(placement).find(slot => slot.role === 'worker')!;
        const slot = { ...worker, id: `${shop.x}:${shop.y}:${worker.id}` };
        const visual = this.addVisitor(this.interactionPoint(shop, slot), 0);
        this.occupyFurniture(visual, 0, { shop, slot });
        this.previewVisitors.push(visual);
      }
    }
    if (preview && layout) {
      const visits = layout.visits;
      const ramen = groupRooms(shops).filter(group => group[0].kind === 0);
      const samples: NonNullable<VisitorVisual['occupied']>[] = [];
      if (artPreview) {
        for (const group of ramen) {
          const booths = group.flatMap((room, rank) => roomFurniture(room, rank)
            .filter(item => item.name === 'booth')
            .flatMap(item => item.slots.map(slot => ({
              shop: room, slot: { ...slot, id: `${room.x}:${room.y}:${slot.id}` }
            }))));
          const edgeBooth = booths.at(-1);
          if (edgeBooth) samples.push(edgeBooth);
        }
      }
      for (const [index, sample] of samples.entries()) {
        const { shop, slot } = sample;
        const style = index % people.length;
        const visual = this.addVisitor(this.interactionPoint(shop, slot), style);
        this.occupyFurniture(visual, style, sample);
        if (slot.pose === 'seated') {
          visual.motion = 'eat';
          this.servePlate(visual, shop, slot);
          this.poseVisitor(visual, style, 0);
        }
        this.previewVisitors.push(visual);
      }
      const vacant = visits.filter(visit => !samples.some(sample => sample.slot.id === visit.slot.id));
      const first = chooseVisit(vacant, new Set(), 0);
      const second = first && chooseVisit(vacant, new Set([first.id]), 1);
      [first, second].forEach((visit, style) => {
        if (visit) {
          const points = visit.path.map(point => iso(point.x, point.y, floorHeight));
          const actor = this.addVisitor(points[0], style);
          this.previewVisitors.push(actor);
          this.walkVisitor(actor, style, [...points, ...points.slice(0, -1).reverse()], undefined, -1, style * 860);
        }
      });
    }
  }

  private updateVisits(time: number, game: Game, shift: SceneSession['shift']) {
    if (!shift) {
      this.arrivalAt = 0;
      return;
    }
    const active = [...this.visitors.values()];
    if (!shift.singleVisit && !game.traffic && !active.length) {
      this.getSession().run(false);
      return;
    }
    const pending = active.filter(visitor => !visitor.paid).length;
    if (shift.singleVisit ? active.length > 0 : active.length >= 6 || game.traffic <= pending || time < this.arrivalAt) {
      return;
    }
    const available = shift.visits.filter(visit => !this.reservations.occupied(visit.slot.id));
    const occupied = new Set(active.map(visitor => visitor.visit.id));
    const sample = this.getSession().sandbox && available.find(visit =>
      visit.slot.id.includes(`:${demoBooth}:`) && !occupied.has(visit.id));
    const visit = sample || chooseVisit(available, occupied, this.visitorSequence);
    if (visit) {
      const sequence = this.visitorSequence++;
      this.arrivalAt = time + 470 + (sequence % 3) * 90;
      this.startVisit(visit, sequence, Boolean(shift.singleVisit));
    }
  }

  private addVisitor(point: Point, style: number): VisitorVisual {
    const actor = this.scene.add.container(point.x, point.y);
    const key = visitorKey('walk', style, 0);
    const body = this.scene.textures.exists(key) ? this.scene.add.sprite(0, 0, key).setScale(14 / 60) : this.scene.add.graphics();
    if (body instanceof Phaser.GameObjects.Sprite) {
      actor.add(this.scene.add.ellipse(0, 0, 7, 3, 0x081119, 0.55));
    }
    actor.add(body);
    const visual = { actor, body };
    this.poseVisitor(visual, style, 0);
    return visual;
  }

  private poseVisitor(visual: VisitorVisual, style: number, time: number, direction = 0) {
    const { actor, body, occupied, prop, motion } = visual;
    const { x, y } = groundAt({ x: actor.x, y: actor.y + floorHeight });
    const bounds = { minX: x, maxX: x, minY: y, maxY: y };
    let behind = -1;
    const scenery = this.floor.getScenery();
    let ahead = scenery.length;
    scenery.forEach((item, index) => {
      const order = occlusion(item.bounds, bounds);
      if (order < 0) {
        behind = index;
      } else if (order > 0) {
        ahead = Math.min(ahead, index);
      }
    });
    const position = Math.min(behind + 1, ahead);
    const furniture = occupied && this.furnitureForSlot(occupied.slot);
    const nearSeat = occupied && this.isNearDemoSeat(occupied.slot);
    actor.setDepth(furniture && occupied
      ? furniture.base.depth + (nearSeat ? 0.75 : occupiedLayer(occupied.slot, Boolean(furniture.booth)))
      : sceneryDepth + 2 * position - 1 + Phaser.Math.Clamp(actor.y / 2000, -0.45, 0.45));
    prop?.setDepth(furniture ? furniture.base.depth + 0.6 : actor.depth + 0.1);
    if (body instanceof Phaser.GameObjects.Sprite) {
      const key = visitorAnimation(direction ? 'walk' : motion ?? 'idle', style);
      if (body.anims.currentAnim?.key !== key && this.scene.anims.exists(key)) {
        body.play(key).setOrigin(0.5, 0.985);
      }
      body.setY(motion === 'sit' || motion === 'eat' ? (body.displayOriginY - seatedSpriteHip) * body.scaleY : 0);
      if (furniture?.booth) {
        const { cushion, tabletop, nearCushion, nearTabletop } = furniture.booth;
        body.setFlipX(nearSeat ? nearTabletop.x < nearCushion.x : tabletop.x < cushion.x);
      }
      else if (occupied) body.setFlipX(occupied.slot.facing.x < occupied.slot.facing.y);
      else if (direction) body.setFlipX(direction < 0);

    } else {
      body.clear();
      drawPerson(body, 0, 0, people[style], time);
    }
  }

  private walkVisitor(visitor: VisitorVisual, style: number, points: Point[], onComplete?: () => void, loop = 0, delay = 0) {
    let duration = 0;
    const segments = points.slice(1).map((to, index) => {
      const from = points[index];
      const start = duration;
      duration += Math.max(95, Math.hypot(to.x - from.x, to.y - from.y) * 16);
      return { from, to, start, end: duration };
    });
    if (!segments.length) {
      onComplete?.();
      return;
    }
    // One tween preserves route timing even when a frame spans several waypoints.
    const tween = this.scene.tweens.addCounter({
      from: 0, to: duration, duration, delay, repeat: loop,
      onUpdate: tween => {
        const elapsed = tween.getValue() ?? 0;
        const segment = segments.find(({ end }) => elapsed <= end) ?? segments[segments.length - 1];
        const fraction = (elapsed - segment.start) / (segment.end - segment.start);
        const { from, to } = segment;
        visitor.actor.setPosition(Phaser.Math.Linear(from.x, to.x, fraction), Phaser.Math.Linear(from.y, to.y, fraction));
        this.poseVisitor(visitor, style, elapsed, to.x - from.x);
      },
      onComplete: () => {
        this.routes.delete(visitor.actor);
        onComplete?.();
      }
    });
    this.routes.set(visitor.actor, tween);
  }

  private furnitureForSlot(slot: InteractionSlot) {
    return this.floor.furnitureForSlot(slot);
  }

  private isNearDemoSeat(slot: InteractionSlot) {
    return slot.id.endsWith(`:${demoBooth}:visitor:1`);
  }

  private interactionPoint(shop: Shop, slot: InteractionSlot) {
    const furniture = this.furnitureForSlot(slot);
    const seat = this.isNearDemoSeat(slot) ? furniture?.booth?.nearCushion : furniture?.booth?.cushion;
    return (slot.role === 'worker' ? furniture?.worker : seat)
      ?? roomPoint(shop, slot.anchor.x, slot.anchor.y, slot.pose === 'seated' ? 0.65 : 0);
  }

  private occupyFurniture(visual: VisitorVisual, style: number, { shop, slot }: NonNullable<VisitorVisual['occupied']>) {
    visual.occupied = { shop, slot };
    visual.motion = slot.role === 'worker' ? 'work' : slot.pose === 'seated' ? 'sit' : 'idle';
    this.poseVisitor(visual, style, 0);
  }

  private servePlate(visual: VisitorVisual, shop: Shop, slot: InteractionSlot) {
    const booth = this.furnitureForSlot(slot)?.booth;
    const surface = (this.isNearDemoSeat(slot) ? booth?.nearTabletop : booth?.tabletop)
      ?? roomPoint(shop, slot.anchor.x + slot.facing.x * 0.55, slot.anchor.y + slot.facing.y * 0.55, 0.55);
    const plate = visual.prop = this.scene.add.graphics();
    plate.fillStyle(0x281b1a, 0.9).fillEllipse(surface.x, surface.y + 0.6, 5, 2.8);
    plate.fillStyle(0xf5dfbe).fillEllipse(surface.x, surface.y, 4.7, 2.1);
    plate.fillStyle(0xb56331).fillEllipse(surface.x, surface.y, 2.5, 1.15);
    visual.actor.once('destroy', () => { if (plate.scene) plate.destroy(); });
    return plate;
  }

  private startVisit(visit: Visit, sequence: number, singleVisit = false) {
    if (!this.reservations.reserve(visit.slot.id, sequence)) return;
    const { shop, path, slot } = visit;
    const points = path.map(point => iso(point.x, point.y, floorHeight));
    if (slot.pose === 'seated') {
      points.push(this.interactionPoint(shop, slot));
    }
    const destination = points[points.length - 1];
    const style = Math.floor(sequence / 3 + sequence % 3) % visitorAtlases.walk.frames.length;
    const visual = this.addVisitor(points[0], style);
    const ticket: Visitor = { visit, style, paid: false, actor: visual.actor };
    this.visitors.set(sequence, ticket);
    this.walkVisitor(visual, style, points, () => {
      if (!this.visitors.has(sequence) || !this.getSession().running) return;
      this.occupyFurniture(visual, style, { shop, slot });
      const seated = slot.pose === 'seated' && slot.action === 'eat';
      const demonstration = this.getSession().sandbox && slot.id.includes(`:${demoBooth}:`);
      const wait = seated ? (demonstration ? 620 : 190) : 0;
      const eat = () => {
        if (!this.visitors.has(sequence) || !this.getSession().running) return;
        if (seated) {
          visual.motion = 'eat';
          ticket.prop = this.servePlate(visual, shop, slot);
          this.poseVisitor(visual, style, 0);
        }
        if (!demonstration) ticket.label = this.showActivity(destination, shop.kind);
      };
      if (wait) this.scene.time.delayedCall(wait, eat);
      else eat();
      const duration = demonstration ? 3400 + wait : activities[shop.kind].duration;
      this.scene.time.delayedCall(duration, () => {
        if (!this.visitors.has(sequence) || !this.getSession().running) return;
        if (ticket.label) this.removeLabel(ticket.label);
        ticket.label = undefined;
        const revenue = this.getSession().completeVisit(shop, slot.equipment);
        if (revenue !== null) {
          ticket.paid = true;
          this.showRevenue(destination, revenue);
        }
        visual.prop?.destroy();
        ticket.prop = visual.prop = undefined;
        visual.occupied = undefined;
        visual.motion = undefined;
        this.walkVisitor(visual, style, [...points].reverse(), () => {
          visual.actor.destroy();
          this.visitors.delete(sequence);
          this.reservations.release(sequence);
          if (singleVisit) this.getSession().run(false);
        });
      });
    });
  }

  private showActivity(point: Point, kind: number) {
    const { mark, theme } = activities[kind];
    const element = document.createElement('div');
    element.classList.add(labelStyles['scene-label'], labelStyles['visitor-label'], theme);
    const icon = document.createElement('span');
    icon.className = labelStyles['visitor-label-icon'];
    element.append(icon, mark);
    return this.addLabel(element, { x: point.x, y: point.y - 15 });
  }

  private showRevenue(point: Point, amount: number) {
    const element = document.createElement('div');
    element.classList.add(labelStyles['scene-label'], labelStyles['revenue-label']);
    element.textContent = `+${amount} CR`;
    const label = this.addLabel(element, { x: point.x, y: point.y - 23 });
    this.scene.tweens.add({
      targets: label, y: label.y - 16, alpha: 0, duration: 850,
      onComplete: () => this.removeLabel(label)
    });
  }

  private addLabel(element: HTMLElement, point: Point) {
    this.labelLayer.append(element);
    const label = { ...point, element, width: element.offsetWidth, height: element.offsetHeight, alpha: 1 };
    this.labels.add(label);
    return label;
  }

  private removeLabel(label: SceneLabel) {
    label.element.remove();
    this.labels.delete(label);
  }

  private positionLabels(camera: Phaser.Cameras.Scene2D.Camera) {
    if (!this.labels.size) {
      return;
    }
    // The tower camera only pans and zooms. Anchor the screen-space labels
    // using the camera's rendered top-left so they track the canvas exactly.
    const origin = camera.getWorldPoint(0, 0, this.labelOrigin);
    for (const { element, x, y, width, height, alpha } of this.labels) {
      const screenX = (x - origin.x) * camera.zoomX;
      const screenY = (y - origin.y) * camera.zoomY;
      element.style.left = `${Math.round(screenX - width / 2)}px`;
      element.style.top = `${Math.round(screenY - height - 4)}px`;
      element.style.opacity = String(this.showLabels() ? alpha : 0);
    }
  }
}
