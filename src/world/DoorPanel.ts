import * as THREE from 'three';

/** The frame stays aligned to the building while each leaf turns on its jamb. */
export class DoorPanel extends THREE.Group {
  private readonly leaves: { pivot: THREE.Group; direction: 1 | -1 }[] = [];

  addLeaf(x: number, direction: 1 | -1, panel: THREE.Object3D) {
    const pivot = new THREE.Group();
    pivot.position.x = x;
    pivot.add(panel);
    this.add(pivot);
    this.leaves.push({ pivot, direction });
  }

  setAngle(angle: number) {
    for (const { pivot, direction } of this.leaves) pivot.rotation.y = angle * direction;
  }
}
