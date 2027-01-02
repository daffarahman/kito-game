import { MathUtils } from 'three';
import { sprues } from '../sandbox.js';
import { returns } from '../shop/layout.js';

export function progress(job) {
  return MathUtils.clamp((job.elapsed - 2) / job.interval, 0, job.count);
}

export function buildPose(person) {
  const job = person.build;
  const y = person.height * 0.54;
  if (job.stage === 'work') {
    const n = progress(job);
    const phase = n % 1;
    const model = job.object.kit;
    const id = model.partIds[Math.floor(n)];
    const tray = sprues(model).trays.find(t => t.ids.includes(id));
    const gate = tray?.slots.find(s => s.id === id)?.gate;
    const x = -0.3 + (gate?.x ?? 0) * 0.86;
    const z = 0.72 + (gate?.z ?? 0) * 0.86;
    const reach = Math.sin(Math.PI * MathUtils.smoothstep(phase, 0.18, 1));
    return { left: [0.18, returns.top + 0.13 + reach * 0.05, 0.58],
      right: [MathUtils.lerp(x, 0.08, reach), returns.top + 0.105 + 0.14 * reach, MathUtils.lerp(z - 0.1, 0.65, reach)] };
  }
  const toss = job.stage === 'toss' ? MathUtils.smoothstep(job.elapsed, 0, 0.44) : 0;
  return { left: [0.18, y, 0.36], right: [-0.21, y + 0.35 * toss, 0.35 + 0.14 * toss] };
}
