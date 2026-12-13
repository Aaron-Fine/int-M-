import { classifyOrbit, OrbitScratch } from '../domain/orbit';
import { interpolate, type StudyRequest, type StudyResult } from '../domain/investigation';
import type { Complex } from '../domain/types';

// One bounded job per explicit change, independent of the live rendering queue.
self.onmessage = ({ data: { quality, pins, cut } }: MessageEvent<StudyRequest>) => {
  const scratch = new OrbitScratch(quality.maxPeriod);
  const inspect = (c: Complex) => classifyOrbit(c, quality, scratch);
  self.postMessage({
    orbits: [inspect(pins[0]), inspect(pins[1])],
    samples: Array.from({ length: 385 }, (_, i) => inspect(interpolate(cut, i / 384))),
  } satisfies StudyResult);
};
