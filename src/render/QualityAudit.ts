import * as THREE from 'three';

const directPrimitive = /^(Box|Sphere|Cylinder|Cone|Capsule|Icosahedron|Octahedron|Dodecahedron|Tetrahedron)Geometry$/;

/** Audits the visible scene, independently from factory sites in the inventory. */
export function auditVisibleMeshes(scene: THREE.Scene, camera: THREE.Camera) {
  const primitives: string[] = [];
  const incompleteMaterials: string[] = [];
  const materialIssues: Record<string, number> = {};
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  let meshes = 0;
  scene.traverseVisible(node => {
    if (!(node instanceof THREE.Mesh) || (node.layers.mask & camera.layers.mask) === 0 ||
        (node.frustumCulled && !frustum.intersectsObject(node))) return;
    meshes++;
    const label = node.name || node.parent?.name || node.geometry.type;
    if (directPrimitive.test(node.geometry.type)) primitives.push(label);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!(material instanceof THREE.MeshStandardMaterial) || !material.map ||
          !material.normalMap || !material.roughnessMap || !material.aoMap) {
        incompleteMaterials.push(label);
        const key = `${material.type} / ${label}`;
        materialIssues[key] = (materialIssues[key] ?? 0) + 1;
      }
    }
  });
  return { meshes, primitives, incompleteMaterials, materialIssues };
}
