import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import ts from 'typescript';
import { ITEMS } from '../src/data/items.ts';
import { NPCS } from '../src/data/npcs.ts';
import { ENEMIES } from '../src/data/enemies.ts';
import { DUNGEONS } from '../src/data/dungeons.ts';
import { REGIONS, POIS } from '../src/data/regions.ts';
import { SKILLS } from '../src/data/skills.ts';
import { Town } from '../src/world/Town.ts';
import { CARAVAN_ROUTES } from '../src/data/caravanRoutes.ts';

const records = [];
const add = (family, state, id, source) => records.push([family, state, id, source]);
const catalog = (family, entries, file) => entries.forEach(entry =>
  add(family, 'básico', `${entry.id}: ${entry.name ?? entry.id}`, file));
catalog('NPC', NPCS, 'src/data/npcs.ts');
catalog('Criatura', ENEMIES, 'src/data/enemies.ts');
catalog('Objeto de inventario', ITEMS, 'src/data/items.ts');
catalog('Habilidad, icono y efecto', SKILLS, 'src/data/skills.ts');
catalog('Región', REGIONS, 'src/data/regions.ts');
catalog('Lugar del mapa', POIS, 'src/data/regions.ts');
catalog('Mazmorra', Object.values(DUNGEONS), 'src/data/dungeons.ts');
catalog('Caravana', CARAVAN_ROUTES, 'src/data/caravanRoutes.ts');
for (const town of Town.specs()) {
  add('Asentamiento', 'básico', town.id + ': ' + town.name, 'src/world/Town.ts');
  for (const building of town.buildings) add('Edificio', 'básico', town.id + '/' + building.anchor + ': ' + building.name, 'src/world/Town.ts');
}
for (const asset of readdirSync('assets', { recursive: true, withFileTypes: true })) {
  if (!asset.isFile() || !/\.glb$/i.test(asset.name)) continue;
  add('Modelo exportado', 'básico', asset.name, asset.parentPath + '/' + asset.name);
}
const detail = JSON.parse(readFileSync('public/world-detail/manifest.json', 'utf8'));
for (const id of detail.materials) for (const channel of ['albedo', 'normal']) {
  add('Textura offline', 'básico', id + '-' + channel, 'scripts/generate-world-detail.py');
}
for (const id of detail.ambiences) add('Audio offline', 'básico', id, 'scripts/generate-world-detail.py');
const factories = /^(box|cyl|cone|sph|mergedMesh|mergeParts|part|oval|bar|cylinder|sphere|addBox|addCylinder|addSphere|makeTextTexture|masonryMaterial|surfaceDetail|getDetailTexture|oakPlanks|useWorldDetail)$/;
const raw = /(?:Box|Sphere|Cylinder|Circle|Cone|Plane|Ring|Torus|Icosahedron|Octahedron|Capsule|Dodecahedron|Tetrahedron)Geometry$/;
for (const entry of readdirSync('src', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.ts$/.test(entry.name) || /\.d\.ts$/.test(entry.name)) continue;
  const path = entry.parentPath + '/' + entry.name;
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const walk = node => {
    const location = path + ':' + (source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1);
    const label = node.kind === ts.SyntaxKind.CallExpression || node.kind === ts.SyntaxKind.NewExpression
      ? node.expression.getText(source).split('.').at(-1) : '';
    const excerpt = node.getText(source).replace(/\s+/g, ' ').slice(0, 142);
    if (raw.test(label) || (node.kind === ts.SyntaxKind.CallExpression && /^(box|cyl|cone|sph)$/.test(label))) {
      add('Geometría de origen', 'primitivo', excerpt, location);
    } else if (/^Mesh(?:Basic|Lambert|Phong|Toon|Standard|Physical)?Material$/.test(label)) {
      add('Material 3D', /\bmap\s*:/.test(excerpt) ? 'básico' : 'plano', excerpt, location);
    } else if (/^(Mesh|InstancedMesh|SkinnedMesh|Points|Sprite|LineSegments|Line|SpotLight|PointLight|DirectionalLight|HemisphereLight|ShaderMaterial|CanvasTexture|DataTexture)$/.test(label) ||
        factories.test(label)) {
      add('Elemento visible', 'básico', excerpt, location);
    } else if ((/^src\/(?:ui\/|game\/(?:UI|Creator)\.ts)/.test(path) &&
      (label === 'el' || label === 'createElement' || ts.isTemplateExpression(node) && /<\w/.test(excerpt)))) {
      add('UI', 'básico', excerpt, location);
    }
    if (ts.isMethodDeclaration(node) || ts.isFunctionDeclaration(node)) {
      const name = node.name?.getText(source);
      if (name && path === 'src/systems/Audio.ts') add('Audio', 'básico', name, location);
      if (name && /^src\/world\//.test(path) && /^(?:build|house|tower|wall|market|lamp|fountain|tent|shrine|camp|castle|bridge|river|water|training|chapel|barn|pine|broad|dead|cactus|rock|grass|flower|mushroom|tree|windmill)/i.test(name)) add('Familia procedural', 'básico', name, location);
      if (name && /(?:update|animate|cast|attack|strike|dodge|blink|effect|particle|burst|impact|spawn|idle)/i.test(name) &&
          /\/(?:game|render)\//.test(path)) add('Animación o efecto', 'básico', name, location);
    }
    ts.forEachChild(node, walk);
  };
  walk(source);
}
records.sort((a, b) => a.join('\t').localeCompare(b.join('\t'), 'es'));
writeFileSync('docs/quality-inventory.tsv', 'familia\testado\telemento\torigen\n' + records.map(row => row.join('\t')).join('\n') + '\n');
console.log(JSON.stringify({ count: records.length, states: records.reduce((counts, [, state]) =>
  ({ ...counts, [state]: (counts[state] ?? 0) + 1 }), {}) }));
