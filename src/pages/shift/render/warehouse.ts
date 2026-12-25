import { tunnelRisk } from '../tunnel';
import { receivingSign } from '../receiving-sign';
import type { FrameOptions } from './frame-options';
import { fixed, Game, items, names, pt, otherSide, type Point } from '../../../entities/shift';
import { readerPost } from '../vaultTap';
import { depthQueue, propOpacity, revealRen } from '../occlusion';
import { cartGrip } from '../projection';
import type { SurfaceLayer } from './surface';
import type { BackdropLayer } from './backdrop';
import type { WorkshopLayer } from './workshop';
import type { AssetsLayer } from './assets';
import type { PaintLayer } from './paint';
import type { LiftLayer } from './lift';
import type { GeometryLayer } from './geometry';
import type { DoorsLayer } from './doors';
import type { CargoLayer } from './cargo';
import type { RoutesLayer } from './routes';
import type { SensorsLayer } from './sensors';
import type { FixturesLayer } from './fixtures';
import type { HatchLayer } from './hatch';
import type { ActorsLayer } from './actors';

export type WarehouseLayer = ReturnType<typeof createWarehouseLayer>;

type Inputs = {
  surfaceLayer: SurfaceLayer;
  backdropLayer: BackdropLayer;
  workshopLayer: WorkshopLayer;
  assets: AssetsLayer;
  paintLayer: PaintLayer;
  elevator: LiftLayer;
  geometryLayer: GeometryLayer;
  doorsLayer: DoorsLayer;
  cargoLayer: CargoLayer;
  routesLayer: RoutesLayer;
  sensorsLayer: SensorsLayer;
  fixturesLayer: FixturesLayer;
  hatchLayer: HatchLayer;
  actorsLayer: ActorsLayer;
};

export function createWarehouseLayer(inputs: Inputs) {
  const { assets } = inputs;
  const { camera, ease, backdrop, screen, amber, red, between, mint, output } = inputs.surfaceLayer;
  const { paintBackdrop } = inputs.backdropLayer;
  const { dispatch, airAndPower, motion, mechanisms, breakerDisplay, cartTracks, latch, activeEdges } = inputs.workshopLayer;
  const { art, props, dimmed } = assets;
  const { glow, ring, line, label } = inputs.paintLayer;
  const { hydraulics, liftLayer } = inputs.elevator;
  const { strips, liftPanel, reader, badgePoint, tags, markerHeight, picking } = inputs.geometryLayer;
  const { drawPassage, drawReceivingDoor, accessLight, drawCurb } = inputs.doorsLayer;
  const { barrelScuffs, tunnelLights, sprite, gatePose, propDisplay, cartHints, passageHint } = inputs.cargoLayer;
  const { overlay, firstStep, boltArc, targeting } = inputs.routesLayer;
  const { sensorLoop } = inputs.sensorsLayer;
  const { gripEdges, fixture, caseEdges } = inputs.fixturesLayer;
  const { grilleHint, hatch } = inputs.hatchLayer;
  const { queueActors, pass } = inputs.actorsLayer;

  function drawWarehouse(g: Game, clock: number, options: FrameOptions = {}) {
    const effect = g.events.effect;
    const age = effect ? g.time - effect.t : 10;
    const reveal = drawFloor(g, clock, options, age);
    const cart = drawByDepth(g, clock, options, age, reveal);
    drawForeground(g, age);
    drawPrompts(g, clock, options, age, cart);
  }

  function drawFloor(g: Game, clock: number, options: FrameOptions, age: number) {
    const { selected, aim = '', trail, hint } = options;
    const { s } = camera;
    const effect = g.events.effect;
    const lever = effect?.item === 'light' ? ease((age - 0.1) / 0.32) : 1;
    const blackOut = g.props.power ? 1 - lever : lever;
    const emergencyLight = blackOut > 0.5;
    if (output.standby !== emergencyLight) {
      output.standby = emergencyLight;
    }
    const moving = output.c.canvas === backdrop;
    paintBackdrop(g, blackOut, moving);
    if (!moving) {
      output.c.save();
      output.c.resetTransform();
      output.c.drawImage(backdrop, 0, 0);
      output.c.restore();
    }
    dispatch(g, emergencyLight);
    const reveal = g.door10.inside
      ? 0
      : assets.cutaway(output.c, g, screen(g.player.pos), s, output.standby ? art.behindDark : art.behind);
    output.c.save();
    airAndPower(g);
    output.c.globalAlpha = g.props.power ? Math.min(1, 0.67 + 0.3 * Math.sin(g.time * 3.5) + motion.rattle) : 0.16;
    glow(screen(pt(7, 0.11), 2.13), 64 * s, blackOut ? '#ff2215c0' : '#ff421c65');
    output.c.restore();
    hydraulics(g);
    liftLayer(g, 'platform');
    strips.length = 0;
    const handlePosition = blackOut + motion.rattle * (1 - 2 * blackOut);
    const displayTime = motion.displayTime;
    mechanisms(g, handlePosition);
    if (g.watch) drawPassage();
    if (g.receiving && g.door10.progress === 1) {
      drawReceivingDoor(g);
      const sign = receivingSign(screen, camera.s);
      const arc = options.arc;
      const covered = arc && Math.abs(arc.x - sign.x) < 116 + sign.half &&
        sign.y > arc.y - sign.extent && sign.y < arc.y + 116 + sign.extent;
      if (!covered) inputs.workshopLayer.receivingDisplay(sign);
    }
    breakerDisplay(g.props.power);
    barrelScuffs();
    cartTracks(g);
    overlay(g, aim, trail, !!options.preview);
    if (!g.delivery) sensorLoop(g, clock);
    tunnelLights(displayTime);
    if (!g.passages.transit) gripEdges('rail', screen(fixed.rail, 1.05), -.5, 24, 10);
    if (g.props.canService && !g.ventilation.changingFloor)
      grilleHint('service', fixed.service, ease((g.time - g.props.barrelMovedAt - .5) / .32));
    for (const id of ['locker', 'radio', 'light', 'computer', 'rail', 'tunnel', 'lift'] as const) {
      fixture(g, id, selected, hint, aim, g.targets.at(id), handlePosition);
    }
    if (
      !g.passages.transit &&
      !aim &&
      (selected === 'rail' || selected === 'tunnel' || (g.cargo.carried && (g.targets.near('rail') || g.targets.near('tunnel'))))
    ) {
      const id = selected === 'rail' || selected === 'tunnel' ? selected : g.targets.near('rail') ? 'rail' : 'tunnel';
      const p = g.player.route.at(-1) ?? g.player.pos;
      const landing = id === 'rail' ? options.effect?.move?.to ?? otherSide(id, p) ?? pt(p.x <= 3 && p.y <= 2 ? 4 : 3, 1) : fixed.tunnel;
      const radius = g.passages.noise(id);
      if (radius) {
        output.c.save();
        output.c.setLineDash([6, 5]);
        ring(screen(landing), 135 * s * radius, amber + 'c9', 1.6);
        output.c.restore();
      }
    }
    return reveal;
  }

  function drawByDepth(g: Game, clock: number, options: FrameOptions, age: number, reveal: number) {
    const { selected, aim = '', hint } = options;
    const { s } = camera;
    const effect = g.events.effect;
    const displayTime = motion.displayTime;
    const queue = depthQueue();
    const { add } = queue;
    const opacity = (p: Point, height: number, width: number) =>
      g.zone.warehouse && revealRen(g) ? propOpacity(g.player.pos, p, height, width, g.player.quiet) : 1;
    const box = g.cargo.parcel;
    if (box.kind === 'home')
      add(fixed.case, () => {
        output.c.save();
        output.c.globalAlpha = opacity(fixed.case, 185, 80);
        sprite('case', fixed.case, 0.99);
        if (g.cargo.canPickUp) caseEdges(fixed.case, .99, 1);
        output.c.restore();
        fixture(g, 'case', selected, hint, aim);
      });
    const t = ease(age / 0.46);
    const { pos: door, settled } = gatePose(g);
    add(door, () => {
      output.c.save();
      output.c.globalAlpha = opacity(door, 300, 65);
      sprite('gate', door);
      if (settled) {
        latch(g);
        if (g.vault.doorLocked && !g.vault.open) {
          glow(screen(door, 1.42), 114 * s, '#fe3625a0');
          for (const z of [1.32, 1.52]) {
            line(screen(pt(1.57, 2.65), z), screen(pt(2.43, 2.65), z), red, 11 * s);
          }
        } else fixture(g, 'door', selected, hint, aim);
      }
      output.c.globalAlpha = opacity(readerPost, 200, 26);
      accessLight(g, '09', reader());
      output.c.restore();
    });
    const sliding = effect?.kind === 'cart' && age < 0.52;
    const nudge = motion.cue('cart') * 0.121 * (g.props.canRoll(1) ? 1 : g.props.canRoll(-1) ? -1 : 0);
    const cart = sliding
      ? between(effect.p, effect.q, ease((age - 0.09) / 0.34))
      : pt(g.props.cart.x + nudge, g.props.cart.y);
    add(cart, () => {
      // Let the destination and Ren show through when using the floor behind the load.
      const behind = (q: Point) => {
        const dx = g.props.cart.x - q.x,
          dy = g.props.cart.y - q.y;
        return dx > 0 && dy > 0 && dx + dy <= 4 && Math.abs(dx - dy) < 1;
      };
      const goal = g.player.route.at(-1);
      output.c.save();
      output.c.globalAlpha = goal && g.zone.warehouse && behind(goal) ? 0.35 : opacity(cart, 200, 94);
      // A brief translucent silhouette shows the slide behind the lift stack.
      // Keep the normal depth mask for hit testing.
      if (effect?.kind === 'cart' && age < 1.4 && options.feedback !== false) {
        output.c.save();
        output.c.globalAlpha *= .52 * ease((1.4 - age) / .55);
        props.get('cart')!.draw(cart, 0, 1, true);
        output.c.restore();
      }
      sprite('cart', cart);
      const base = screen(cart);
      const grip = g.props.cartMoved ? undefined : cartGrip(base, s, p => props.get('cart')!.contains(p, base));
      picking.cartBase = base;
      picking.visibleGrip = grip;
      if (grip) {
        output.c.translate(grip.x, grip.y);
        output.c.transform(s, grip.slope * s, 0, Math.max(s, .2), 0, 0);
        propDisplay(displayTime, 'cart', g.props.canRoll(1));
      }
      output.c.restore();
      fixture(g, 'cart', selected, hint, aim, cart);
    });
    const moved = ease((g.time - g.props.barrelMovedAt - 0.075) / 0.52);
    const drum = between(fixed.service, g.props.barrel, moved);
    add(drum, () => {
      const image = (output.standby ? dimmed : art).barrel;
      const a = screen(drum, 0.5 + 0.033 * Math.sin(moved * Math.PI));
      output.c.save();
      const foot = screen(drum);
      output.c.translate(foot.x, foot.y);
      output.c.scale(1, 0.5);
      glow(pt(0, 0), 94 * s, '#040c18ea');
      output.c.restore();
      output.c.save();
      output.c.globalAlpha = opacity(drum, 140, 72);
      output.c.translate(a.x, a.y);
      output.c.rotate(0.095 * Math.sin(moved * Math.PI * 2));
      output.c.drawImage(image, -144 * s, -144 * s, 288 * s, 288 * s);
      output.c.translate(10 * s, -11 * s);
      output.c.transform(s, -.1 * s, 0, 1.15 * s, 0, 0);
      propDisplay(displayTime, 'barrel', g.props.canShiftBarrel);
      output.c.restore();
    });
    if (g.ventilation.inside || g.ventilation.changingFloor) add(fixed.service, () => hatch(g));
    queueActors(queue, g, false, clock, reveal);
    if (box.kind === 'floor' && !g.cargo.inReceiving) {
      const drop = effect?.kind === 'drop' ? 1 - ease(age / 0.4) : 0;
      add(box.p, () => {
        output.c.save();
        output.c.globalAlpha = opacity(box.p, 62, 55);
        sprite('case', box.p, drop * 0.49, 0.69);
        if (!drop && g.cargo.canPickUp) caseEdges(box.p, 0, .69);
        output.c.restore();
        if (!drop) fixture(g, 'case', selected, hint, aim);
      });
    } else if (box.kind === 'flight' && !g.cargo.inReceiving) {
      const f = ease((g.time - box.start - 0.18) / (box.lands - box.start - 0.18));
      const p = between(box.from, box.to, f);
      add(p, () => ring(screen(p), 38 * s, '#0007', 3));
      add(box.to, () => sprite('case', p, 0.82 * (1 - f) + 1.55 * Math.sin(f * Math.PI), 0.69));
    }
    if (!g.door10.inside && g.cargo.carried && effect?.item === 'case' && effect.kind === 'use' && age < 0.49) {
      const f = ease((age - 0.08) / 0.41);
      const carried = between(effect.q, g.player.pos, 0.82 * f);
      add(carried, () =>
        effect.q === fixed.case
          ? sprite('case', carried, 0.99 + 0.25 * f + 0.11 * Math.sin(f * Math.PI), 1 - 0.4 * f)
          : sprite('case', carried, 0.52 * f, 0.69),
      );
    }
    if (!g.door10.inside && g.cargo.carried && effect?.kind === 'magnet' && effect.item === 'case' && t < 1) {
      const carried = between(effect.q, effect.p, t);
      add(carried, () =>
        sprite(
          'case',
          carried,
          effect.q === fixed.case ? 1 : t,
          (effect.q === fixed.case ? 1 : 0.7) * (1 - 0.4 * t),
        ),
      );
    }
    queue.paint();
    return cart;
  }

  function drawForeground(g: Game, age: number) {
    const { s } = camera;
    const effect = g.events.effect;
    if (effect && age < 0.6 && (effect.kind === 'steal' || effect.kind === 'scan')) {
      const steal = effect.kind === 'steal';
      const hand = screen(g.player.pos, g.player.quiet ? 0.92 : 1.32);
      const ten = effect.badge === '10';
      const a = steal ? badgePoint(effect.q, ten && g.watch ? g.watch.heading : g.patrolGuard.heading) : hand;
      const b = steal ? hand : reader();
      const f = ease((age - 0.06) / 0.39);
      const p = between(a, b, f);
      p.y -= 56 * s * Math.sin(Math.PI * f);
      pass(p, -0.08 - 0.5 * Math.sin(Math.PI * f), ten);
    }
    if (g.receiving) drawCurb('hall', g, output.standby ? 0.6 : 1);
    liftLayer(g, 'railing');
    if (g.zone.warehouse && !g.lift.moving && !g.lift.departing) {
      const lamp = liftPanel(g);
      output.c.save();
      output.c.transform(s, .5 * s, 0, s, lamp.x, lamp.y);
      output.c.fillStyle = '#06202c';
      output.c.fillRect(-21, -16, 42, 32);
      const tint = g.cargo.carried ? amber : mint;
      activeEdges('lift', 21, 14, tint);
      output.c.fillStyle = tint;
      if (g.cargo.carried) {
        for (let i = 0; i < 3; i++)
          for (const sign of [-1, 1]) output.c.fillRect(sign * i * 5 - 3, -10 + i * 5, 6, 6);
        output.c.fillRect(-3, 0, 6, 11);
      } else {
        output.c.fillRect(-3, -11, 6, 5);
        output.c.fillRect(-8, -7, 16, 11);
        output.c.fillRect(-11, 3, 22, 4);
        output.c.fillRect(-3, 8, 6, 4);
      }
      output.c.restore();
    }
  }

  function drawPrompts(g: Game, clock: number, options: FrameOptions, age: number, cart: Point) {
    const { selected, aim = '', throwAt, hint, showAdvice = true } = options;
    const { s } = camera;
    const effect = g.events.effect;
    const box = g.cargo.parcel;
    const t = ease(age / 0.46);
    if (!g.zone.warehouse) {
      tags.clear();
      strips.length = 0;
      return;
    }
    if (g.lift.departing) return;
    if (effect && t < 1 && ['magnet', 'blink'].includes(effect.kind)) {
      const a = screen(effect.p, 1),
        b = screen(effect.q, 1);
      output.c.globalAlpha = 1 - t;
      line(a, b, mint, 4);
      glow(a, 66, mint + 'aa');
      glow(b, 52, mint + 'ab');
      output.c.globalAlpha = 1;
    }
    if (g.lift.moving) glow(screen(fixed.lift, g.lift.platformHeight), 270 * s, '#55e4f43c');
    if (!aim) cartHints(g, cart);
    tags.clear();
    if (g.passages.waitingInside && !options.arc) {
      const tr = g.passages.transit!;
      for (const exit of [tr.from, tr.to]) ring(screen(exit), 57 * s, tunnelRisk(g, exit) ? red : mint, 2);
      if (showAdvice) label(screen(fixed.tunnel, 1.7), 'В укрытии', mint);
    }
    if (box.kind === 'guard') label(screen(g.patrolGuard.pos, 2.77), 'К-17', amber);
    for (const id of items) {
      if (id === 'service' || id === 'barrel' || id === 'door' || (id === 'locker' && g.player.hidden)) continue;
      if (id === 'case' && (g.door10.inside || !g.cargo.canPickUp || g.passages.beforeVault)) continue;
      if ((id === 'rail' || id === 'tunnel') && !aim) {
        if (!g.passages.transit && (g.equipment.optic || selected === id)) passageHint(g, id, selected === id);
        continue;
      }
      const a = id === 'lift' ? liftPanel(g) : screen(id === 'cart' ? cart : g.targets.at(id), markerHeight(g, id)),
        target = g.cargo.carried ? id === 'lift' : id === 'case';
      const active = aim === 'magnet' && g.equipment.magnetic(id);
      if (aim === 'blink' || !camera.contains(a)) continue;
      const color = active || selected === id ? mint : target ? amber : g.targets.near(id) ? mint : '#baf3ff';
      if (
        active ||
        (id === 'case' && box.kind === 'floor') ||
        (g.equipment.optic && aim !== 'magnet')
      ) {
        const b = pt(
          a.x + (id === 'lift' ? -32 : id === 'case' && box.kind === 'floor' ? 38 : 0),
          a.y - (id === 'lift' ? -26 : id === 'cart' ? 38 : 24),
        );
        tags.set(
          id,
          label(
            b,
            id === 'case' ? 'К-17' : names[id],
            color,
            a,
          ),
        );
      }
    }
    if (hint === 'step' && !options.preview) firstStep(clock);
    boltArc(g, throwAt);
    targeting(g, clock);
  }

  return { drawWarehouse };
}
