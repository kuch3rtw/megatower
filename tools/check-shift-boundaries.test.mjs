import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { checkSource } from './check-shift-boundaries.mjs';

const model = 'entities/shift/model/';
const system = model + 'systems/probe.ts';
const check = (from, code) => checkSource(path.resolve('src', from), code);

test('allows composition, forecast, domain types and the public API', () => {
  for (const [file, code] of [
    [model + 'game.ts', "import { Cargo } from './systems/cargo'"],
    [model + 'game.ts', "import { simulate } from './session/simulation'"],
    [model + 'forecast.ts', "import type { Point } from './world'"],
    [system, "import type { CargoPort } from '../ports'"],
    ['pages/shift/probe.ts', "import { Game } from '../../entities/shift'"],
  ]) assert.deepEqual(check(file, code), []);
});

test('rejects indirect syntax and type-only dependencies on the composition root', () => {
  for (const code of [
    "import type { Game as Session } from '../game'",
    "export * from '../game'",
    "type State = Pick<import('../game').Game, 'time'>",
    "const lazy = import('../game')",
    "const root = require('../game')",
  ]) assert.match(check(system, '\n' + code)[0], /probe\.ts:2:\d+ Game is the composition root/);
});

test('isolates implementations, contracts and simulation', () => {
  assert.match(check(system, "import type { Cargo } from './cargo'")[0], /concrete systems/);
  assert.match(check(system, "import { Game } from '../..'")[0], /simulation/);
  assert.match(check(system, "import React from 'react'")[0], /simulation/);
  assert.match(check(system, 'import(name)')[0], /string literal/);
  assert.match(check(model + 'ports/probe.ts', "export * from '../world'")[0], /only import or export types/);
});

test('checks layer direction and public entry points', () => {
  assert.match(check('shared/probe.ts', "import '../entities/shift'")[0], /higher layer/);
  assert.match(check('features/shift-controls/probe.ts', "import '../../pages/shift/runtime'")[0], /higher layer/);
  assert.match(check('pages/shift/probe.ts', "import '../../entities/shift/model/guard'")[0], /public index/);
  assert.match(check('pages/shift/probe.ts', "import '../../features/shift-controls/Controls'")[0], /public index/);
});

test('keeps state out of command interfaces and requires readonly view fields', () => {
  const port = model + 'ports/probe.ts';
  assert.deepEqual(check(port, 'interface DoorView { readonly open: boolean; blocked(): boolean }'), []);
  assert.deepEqual(check(port, 'interface DoorCommands { close(): void }'), []);
  assert.match(check(port, 'interface DoorView { open: boolean }')[0], /must be readonly/);
  assert.match(check(port, 'interface DoorCommands { readonly open: boolean }')[0], /methods only/);
});

test('rejects bulk writes to another system even through a local alias', () => {
  assert.match(check(system, 'const door = g.door10; Object.assign(door, { inside: true })')[0], /owner commands/);
  assert.deepEqual(check(system, 'Object.assign({}, state)'), []);
  for (const file of ['forecast.ts', 'session/forecast-fork.ts'])
    assert.match(check(model + file, 'Object.assign(future.player, source.player)')[0], /owner commands/);
});

test('keeps forecasting and systems independent of the session implementation', () => {
  assert.match(check(model + 'forecast.ts', "import { Game } from './game'")[0], /composition root/);
  assert.match(check(model + 'session/simulation.ts', "import type { Game } from '../game'")[0], /composition root/);
  assert.match(check(system, "import '../session/simulation'")[0], /orchestration/);
  assert.match(check(model + 'forecast.ts', "import './session/forecast-fork'")[0], /orchestration/);
});
