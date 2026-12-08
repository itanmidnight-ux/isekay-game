import * as THREE from 'three';
import { CARAVAN_ROUTES, type CaravanRoute } from '../data/caravanRoutes';
import { buildDraftHorse, buildWagon } from '../world/CaravanModels';

const SPEED = 4.5;
const STOP_SECONDS = 15;

export function caravanPath(route: CaravanRoute) {
  const stops = route.stops.map(([x, z]) => new THREE.Vector2(x, z));
  const path = [stops[0]];
  for (let i = 1; i < stops.length - 1; i++) {
    const corner = stops[i];
    const before = corner.clone().lerp(stops[i - 1], Math.min(0.3, 8 / corner.distanceTo(stops[i - 1])));
    const after = corner.clone().lerp(stops[i + 1], Math.min(0.3, 8 / corner.distanceTo(stops[i + 1])));
    path.push(...new THREE.QuadraticBezierCurve(before, corner, after).getPoints(8));
  }
  path.push(stops[stops.length - 1]);
  return path;
}

const routeGeometry = new WeakMap<CaravanRoute, { points: THREE.Vector2[]; lengths: number[]; total: number }>();
function routeShape(route: CaravanRoute) {
  let shape = routeGeometry.get(route);
  if (!shape) {
    const points = caravanPath(route);
    const lengths = points.slice(1).map((point, i) => point.distanceTo(points[i]));
    shape = { points, lengths, total: lengths.reduce((sum, length) => sum + length, 0) };
    routeGeometry.set(route, shape);
  }
  return shape;
}

export function caravanSample(route: CaravanRoute, elapsed: number) {
  const { points, lengths, total } = routeShape(route);
  const travelSeconds = total / SPEED;
  const leg = travelSeconds + STOP_SECONDS;
  const phase = (Math.max(0, elapsed) + STOP_SECONDS / 2) % (leg * 2);
  const origin = phase < leg ? 0 : 1;
  const local = phase % leg;
  const progress = Math.max(0, local - STOP_SECONDS) * SPEED;
  const traveled = origin === 0 ? progress : total - progress;
  let distance = traveled;
  let segment = 0;
  while (segment < lengths.length - 1 && distance > lengths[segment]) distance -= lengths[segment++];
  const a = points[segment], b = points[segment + 1];
  const fraction = THREE.MathUtils.clamp(distance / lengths[segment], 0, 1);
  const turn = 1 - THREE.MathUtils.smoothstep(local, 0, 5);
  return {
    x: THREE.MathUtils.lerp(a.x, b.x, fraction), z: THREE.MathUtils.lerp(a.y, b.y, fraction),
    yaw: Math.atan2(b.x - a.x, b.y - a.y) + (origin === 1 ? Math.PI : 0) + Math.PI * turn,
    origin, waiting: local < STOP_SECONDS, distance: traveled, turning: turn > 0 && turn < 1,
    ready: local >= 5 && local < STOP_SECONDS,
  };
}

export class Caravans {
  readonly entries;
  passenger?: { id: string; destination: number; cargo: boolean };
  private readonly point = new THREE.Vector3();

  constructor(parent: THREE.Group, driverModel: (id: string) => THREE.Group | undefined) {
    this.entries = CARAVAN_ROUTES.map(route => {
      const group = new THREE.Group();
      group.name = `caravan:${route.id}`;
      const wagon = buildWagon(route.id === 'vega', driverModel(route.model));
      const team = [buildDraftHorse(0x875238, 0x382620), buildDraftHorse(0x66564b, 0x2d2824)];
      const tack = new THREE.BufferGeometry();
      const lines = new THREE.BufferAttribute(new Float32Array(8 * 2 * 3 * 3), 3).setUsage(THREE.DynamicDrawUsage);
      tack.setAttribute('position', lines);
      const harness = new THREE.LineSegments(tack, new THREE.LineBasicMaterial({ color: 0x483126 }));
      harness.frustumCulled = false;
      group.add(wagon.cart, ...team.map(horse => horse.root), harness);
      parent.add(group);
      return { route, group, ...wagon, team, lines, sample: caravanSample(route, 0) };
    });
  }

  update(elapsed: number, ground: (x: number, z: number) => number, player: THREE.Vector3) {
    for (const entry of this.entries) {
      const sample = entry.sample = caravanSample(entry.route, elapsed);
      const { x, z, distance, yaw, waiting, turning } = sample;
      entry.group.visible = this.passenger?.id === entry.route.id || Math.hypot(player.x - x, player.z - z) < 180;
      if (!entry.group.visible) continue;
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const height = (side: number, along: number) => ground(x + cos * side + sin * along, z - sin * side + cos * along);
      const base = height(0, 0);
      entry.group.position.set(x, base, z);
      entry.group.rotation.y = yaw;
      entry.cart.rotation.x = -Math.atan2(height(0, 0.85) - height(0, -0.99), 1.84);
      entry.cart.rotation.z = Math.atan2(height(1.02, 0) - height(-1.02, 0), 2.04);
      const courseAhead = caravanSample(entry.route, elapsed + 0.35).yaw;
      const delta = Math.atan2(Math.sin(courseAhead - yaw), Math.cos(courseAhead - yaw));
      for (const { axle, wheel, radius } of entry.wheels) {
        wheel.rotation.z = distance / radius * (sample.origin === 0 ? -1 : 1);
        axle.rotation.y = Math.PI / 2 + (axle.position.z > 0 ? THREE.MathUtils.clamp(delta, -0.38, 0.38) : 0);
      }
      if (entry.head) {
        entry.head.rotation.y = Math.sin(elapsed * 0.7) * 0.10;
        entry.head.rotation.x = Math.sin(elapsed * 3.2) * 0.036;
      }

      let vertex = 0;
      const line = (from: THREE.Vector3, to: THREE.Vector3, bend: number) => {
        for (let j = 0; j < 3; j++) for (const t of [j / 3, (j + 1) / 3]) {
          this.point.lerpVectors(from, to, t);
          this.point.y -= Math.sin(Math.PI * t) * bend;
          entry.lines.setXYZ(vertex++, this.point.x, this.point.y, this.point.z);
        }
      };
      entry.team.forEach((horse, index) => {
        const side = index === 0 ? -0.68 : 0.68;
        const along = 3.6;
        horse.root.position.set(side, height(side, along) - base, along);
        horse.root.rotation.x = -Math.atan2(height(side, along + 0.7) - height(side, along - 0.7), 1.4);
        const paced = !waiting || turning;
        const phase = (turning ? elapsed * 5 : distance * 2.6 * (sample.origin === 0 ? 1 : -1)) + index * 0.43;
        horse.body.position.y = paced ? Math.sin(phase * 2) * 0.027 : Math.sin(elapsed * 1.9) * 0.012;
        horse.head.rotation.x = paced ? Math.sin(phase) * 0.095 : Math.sin(elapsed * 1.5) * 0.045;
        for (const { hip, knee, phase: offset, rear } of horse.legs) {
          const swing = Math.sin(phase + offset);
          hip.rotation.x = paced ? swing * 0.42 : 0;
          knee.rotation.x = paced ? Math.max(0, swing) * (rear ? 0.45 : -0.58) : 0;
        }
        entry.cart.updateMatrix();
        horse.root.updateMatrix();
        horse.body.updateMatrix();
        horse.head.updateMatrix();
        for (const offset of [-0.16, 0.16]) {
          const trace = new THREE.Vector3(side + offset, 1.01, 2.43).applyMatrix4(entry.cart.matrix);
          const collar = new THREE.Vector3(offset * 1.5, 1.32, 0.4).applyMatrix4(horse.root.matrix);
          line(trace, collar, 0.02);
          const hand = new THREE.Vector3(-0.15 + offset + side * 0.12, 1.79, 1.54).applyMatrix4(entry.cart.matrix);
          const bit = new THREE.Vector3(offset, -0.207, 0.46).applyMatrix4(horse.head.matrix)
            .applyMatrix4(horse.body.matrix).applyMatrix4(horse.root.matrix);
          line(hand, bit, 0.12);
        }
      });
      entry.lines.needsUpdate = true;
    }
  }

  collides(x: number, z: number, radius: number) {
    return this.entries.some(({ group, sample }) => {
      if (!group.visible) return false;
      const dx = x - group.position.x, dz = z - group.position.z;
      if (dx * dx + dz * dz > (6 + radius) ** 2) return false;
      const sin = Math.sin(sample.yaw), cos = Math.cos(sample.yaw);
      const side = Math.abs(dx * cos - dz * sin);
      const length = dx * sin + dz * cos;
      return side < 1.08 + radius && length > -1.45 - radius && length < 5.14 + radius;
    });
  }

  nearby(player: THREE.Vector3) {
    return this.entries.find(entry => entry.group.visible && entry.group.position.distanceToSquared(player) < 5.2 ** 2);
  }
}
