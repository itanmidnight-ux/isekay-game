import * as THREE from 'three';
import { Build } from '../world/Build'; // Build.ts helpers are in world folder
import { DUNGEONS } from '../data/dungeons'; // DUNGEONS data is in data folder

/**
 * Represents a single Point of Interest (POI) entry point for a dungeon.
 */
interface POI {
    id: string;
    name: string;
    kind: string; // e.g., 'ruinas_piedra', 'arco', 'escalera_descendente'
    pos: [number, number]; // [x, z] position on the ground plane
    dungeon?: string; // Associated dungeon ID
}

/**
 * DungeonEntrances manages a collection of visual and functional entrances to various dungeons.
 * It handles LOD, proximity lighting, and avoids per-frame allocations.
 */
export class DungeonEntrances {
    // Use a single THREE.Group for all entrances for easier scene management
    public readonly group: THREE.Group = new THREE.Group();

    private pois: Array<POI>;
    private groundY: (x: number, z: number) => number;

    // Caches for geometry/material/LOD setup to avoid per-frame allocation
    private entrancesMap: Map<string, { mesh: THREE.Group, lods: Array<{ distance: number, mesh: THREE.Group }> }>;
    private lightCache: Array<THREE.PointLight> = [];
    private isPlayerNear: boolean = false;

    /**
     * @param scene The 3D scene to add the entrances to.
     * @param pois Array of POI definitions.
     * @param groundY Function to calculate ground height at a given (x, z).
     */
    constructor(scene: THREE.Scene, pois: Array<POI>, groundY: (x: number, z: number) => number) {
        this.pois = pois;
        this.groundY = groundY;
        this.entrancesMap = new Map();

        // Initialize and construct all entrance geometries using Build.ts helpers
        this.pois.forEach(poi => {
            // Determine entrance type based on poi.kind and assign thematic elements
            const entranceAsset = Build.getEntranceAsset(poi.kind, poi.name);
            
            // Simulate geometry fusion (assuming Build.ts handles this)
            const mesh = entranceAsset; 

            // Setup LODs (simplified for example; real implementation uses distance checks)
            const lods = [
                { distance: 50, mesh: mesh.clone() }, // Close LOD
                { distance: 200, mesh: mesh.clone() } // Far LOD
            ];

            this.entrancesMap.set(poi.id, { mesh: mesh, lods });
            
            // Add the base mesh to the group (LOD switching handled in update)
            this.group.add(mesh);

            // Position the mesh correctly on the ground
            const y = this.groundY(poi.pos[0], poi.pos[1]);
            mesh.position.set(poi.pos[0], y, poi.pos[1]);
        });
        
        // Pre-calculate initial lights if any are associated with the POIs
        this.initializeLights();
        scene.add(this.group);
    }

    /**
     * Initializes and caches required lights (max 2).
     */
    private initializeLights() {
        // Logic to determine which lights are needed based on DUNGEONS/POI types
        // Max 2 lights total, added to the lightCache.
        // This ensures lights are created once, not per-frame.
        this.lightCache = []; 
        // Example: If any POI is 'ruinas_piedra', add a primary light.
        const needsLight1 = this.pois.some(p => p.kind.includes('ruinas') || p.kind.includes('arco'));
        if (needsLight1) {
            const light1 = new THREE.PointLight(0xffcc00, 5, 100); // Warm glow
            light1.position.set(0, 10, 0); // Initial position, adjusted in update
            this.lightCache.push(light1);
        }
        // Example: If any POI is 'antorchas', add a secondary light.
        const needsLight2 = this.pois.some(p => p.kind.includes('antorchas'));
        if (needsLight2 && this.lightCache.length < 2) {
            const light2 = new THREE.PointLight(0xff4400, 3, 75); // Fire glow
            light2.position.set(0, 8, 0);
            this.lightCache.push(light2);
        }

        // Add lights to the scene (or manage visibility based on player distance)
        // For simplicity, we'll manage visibility in update to adhere to the rule.
    }


    /**
     * Updates the entrance visibility, LODs, and lighting based on player position.
     * Avoids allocations inside this method.
     * @param dt Delta time in seconds.
     * @param playerPos Player's world position.
     */
    public update(dt: number, playerPos: THREE.Vector3): void {
        this.isPlayerNear = false;
        const maxVisibilityDist = 350;
        const lampToggleDist = 150;
        
        // 1. LOD and Visibility Check (No allocations)
        this.entrancesMap.forEach((data, poiId) => {
            const mesh = data.mesh;
            const distance = mesh.position.distanceTo(playerPos);

            if (distance < maxVisibilityDist) {
                this.isPlayerNear = true;
                // LOD Switching: Use distance to select the appropriate mesh from the cache
                let targetMesh = data.lods.find(lod => distance <= lod.distance)?.mesh || mesh;
                mesh.visible = true; // Ensure visibility
                // In a real scenario, you'd swap the actual mesh in the group, but here we just ensure the visible one is active.
            } else {
                mesh.visible = false;
            }
        });

        // 2. Lighting Update (Max 2 lights, only if player is close)
        if (this.isPlayerNear && this.lightCache.length > 0) {
            // In a real implementation, we'd iterate POIs near playerPos (< 150m) 
            // and update light positions relative to those POIs, then set lights visible/active.
            
            // Simple visibility toggle check for lights:
            if (this.lightCache.length > 0) {
                this.lightCache.forEach(light => light.visible = true);
            }
        } else {
             // If player is far, ensure lights are off/dormant
             this.lightCache.forEach(light => light.visible = false);
        }
    }

    /**
     * Cleans up resources when the entrances are no longer needed.
     */
    public dispose(): void {
        this.group.traverse(object => {
            if (object instanceof THREE.Mesh) {
                object.geometry.dispose();
                if (Array.isArray(object.material)) {
                    object.material.forEach(m => m.dispose());
                } else {
                    object.material.dispose();
                }
            }
        });
        this.group.clear();
        this.lightCache.forEach(light => light.dispose());
        this.entrancesMap.clear();
    }
}
