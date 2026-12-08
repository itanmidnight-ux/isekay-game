import * as THREE from 'three';
import { CARAVAN_ROUTES, type CaravanRoute } from '../data/caravanRoutes';
import { box, cyl, mergedMesh, sph } from '../world/Build';

const SPEED = 4.5;
const STOP_SECONDS = 15;

export function caravanSample(route: CaravanRoute, elapsed: number) {
  const lengths = route.stops.slice(1).map(([x, z], index) =>
    Math.hypot(x - route.stops[index][0], z - route.stops[index][1]));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const travelSeconds = total / SPEED;
  const leg = travelSeconds + STOP_SECONDS;
  const phase = (Math.max(0, elapsed) + STOP_SECONDS / 2) % (leg * 2);
  const origin = phase < leg ? 0 : 1;
  const local = phase % leg;
  const progress = Math.max(0, local - STOP_SECONDS) * SPEED;
  let distance = origin === 0 ? progress : total - progress;
  let segment = 0;
  while (segment < lengths.length - 1 && distance > lengths[segment]) distance -= lengths[segment++];
  const [ax, az] = route.stops[segment];
  const [bx, bz] = route.stops[segment + 1];
  const fraction = distance / lengths[segment];
  return {
    x: THREE.MathUtils.lerp(ax, bx, fraction), z: THREE.MathUtils.lerp(az, bz, fraction),
    yaw: Math.atan2(bx - ax, bz - az) + (origin === 1 ? Math.PI : 0),
    origin, waiting: local < STOP_SECONDS, distance: origin === 0 ? progress : total - progress,
  };
}

export class Caravans {
  readonly entries;
  passenger?: { id: string; destination: number; cargo: boolean };

  constructor(parent: THREE.Group, driverModel: (id: string) => THREE.Group | undefined) {
    this.entries = CARAVAN_ROUTES.map(route => {
      const cart = new THREE.Group();
      cart.name = `caravan:${route.id}`;
      const bed = mergedMesh([
        box(1.76, 0.17, 2.45, 0, 0.73, 0, 0, 0x815738),
        box(1.68, 0.3, 0.74, 0, 1, 0.67, 0, 0x987451),
        box(0.18, 0.19, 1.25, -0.65, 0.51, 1.58, 0, 0x63442d),
        box(0.18, 0.19, 1.25, 0.65, 0.51, 1.58, 0, 0x63442d),
        ...[-0.58, 0, 0.58].map(x => route.id === 'cobre'
          ? box(0.49, 0.43, 0.73, x, 1.02, -0.54, 0, 0x9c7148)
          : sph(0.32, x, 1.04, -0.57, 0xc7a474, 10)),
      ]);
      cart.add(bed);
      const wheels = [-1, 1].flatMap(side => [-0.75, 0.75].map(z => {
        const wheel = new THREE.Group();
        wheel.add(mergedMesh([
          cyl(0.38, 0.38, 0.16, 14, 0, 0, 0, 0x3a2b22),
          box(0.58, 0.18, 0.08, 0, 0, 0, 0, 0xa17a4b),
          box(0.08, 0.18, 0.58, 0, 0, 0, 0, 0xa17a4b),
        ]));
        wheel.position.set(side * 0.91, 0.39, z);
        wheel.rotation.order = 'ZYX';
        wheel.rotation.z = Math.PI / 2;
        cart.add(wheel);
        return wheel;
      }));
      const driver = driverModel(route.model);
      if (driver) {
        driver.rotation.set(0, 0, 0);
        driver.position.set(0, 0, 2.1);
        cart.add(driver);
      }
      parent.add(cart);
      return { route, cart, wheels, sample: caravanSample(route, 0) };
    });
  }

  update(elapsed: number, ground: (x: number, z: number) => number, player: THREE.Vector3) {
    for (const entry of this.entries) {
      const sample = entry.sample = caravanSample(entry.route, elapsed);
      const { x, z, distance, yaw } = sample;
      entry.cart.visible = this.passenger?.id === entry.route.id || Math.hypot(player.x - x, player.z - z) < 180;
      if (!entry.cart.visible) continue;
      entry.cart.position.set(x, ground(x, z), z);
      entry.cart.rotation.y = yaw;
      for (const wheel of entry.wheels) wheel.rotation.y = distance / 0.38;
    }
  }

  collides(x: number, z: number, radius: number) {
    return this.entries.some(({ cart, sample }) => {
      if (!cart.visible) return false;
      const dx = x - cart.position.x, dz = z - cart.position.z;
      if (dx * dx + dz * dz > (2 + radius) ** 2) return false;
      const sin = Math.sin(sample.yaw), cos = Math.cos(sample.yaw);
      return Math.abs(dx * cos - dz * sin) < 0.94 + radius &&
        Math.abs(dx * sin + dz * cos) < 1.25 + radius;
    });
  }

  nearby(player: THREE.Vector3) {
    return this.entries.find(entry => entry.cart.visible && entry.cart.position.distanceToSquared(player) < 5.2 ** 2);
  }
}
