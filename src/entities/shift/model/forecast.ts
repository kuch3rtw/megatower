import type { Point } from './world';

type PatrolSimulation = {
  readonly patrolGuard: { readonly pos: Point };
  tick(dt: number): void;
};

type ForecastSource = { forkForForecast(): PatrolSimulation };

const stepSeconds = 0.05;
const stepsPerSample = 6;
const samples = 20;

// The optic samples a separate simulation. It never advances the live clock.
export function forecastPatrol(source: ForecastSource): Point[] {
  const future = source.forkForForecast();
  const result: Point[] = [];
  for (let i = 0; i < samples; i++) {
    for (let j = 0; j < stepsPerSample; j++) future.tick(stepSeconds);
    result.push(future.patrolGuard.pos);
  }
  return result;
}
