// Exports the procedural stadium shell to OBJ (one object per part) for the Blender AO bake.
import { writeFileSync, mkdirSync } from 'node:fs';
import * as THREE from 'three';
import { buildShell, floodlightLayout } from '../src/core/shell.js';
import { rr } from '../src/core/geometry.js';

const parts = buildShell({ quality: 'pro' });
// Pitch surface: bake-only occluder/bounce surface (not exported to the GLB)
{
  const shape = new THREE.Shape(); const t = {};
  for (let i = 0; i <= 200; i++) { rr(i / 200, 0, t); if (i === 0) shape.moveTo(t.x, -t.z); else shape.lineTo(t.x, -t.z); }
  const g = new THREE.ShapeGeometry(shape, 1); g.rotateX(-Math.PI / 2);
  parts.pitch_bake = g;
}
// Light rig for the Blender bake (three.js coordinates, Y up)
{
  const floods = floodlightLayout(6).map((f) => ({ pos: f.pos, aim: [-f.pos[0] * 0.35, 0, -f.pos[2] * 0.35] }));
  const lamps = []; const t = {};
  for (let i = 0; i < 120; i++) { rr(i / 120, 72, t); lamps.push([t.x, 8.6, t.z]); rr((i + 0.5) / 120, 100, t); lamps.push([t.x, 8.6, t.z]); }
  writeFileSync('build/lights.json', JSON.stringify({ floods, lamps }));
  console.log('lights', floods.length, 'floods', lamps.length, 'lamps');
}
mkdirSync('build', { recursive: true });
const out = [];
let vOff = 1;
for (const [name, g] of Object.entries(parts)) {
  const geo = g.index ? g : g; const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
  out.push(`o ${name}`);
  for (let i = 0; i < pos.count; i++) out.push(`v ${pos.getX(i).toFixed(4)} ${pos.getY(i).toFixed(4)} ${pos.getZ(i).toFixed(4)}`);
  for (let i = 0; i < pos.count; i++) out.push(`vn ${nor.getX(i).toFixed(4)} ${nor.getY(i).toFixed(4)} ${nor.getZ(i).toFixed(4)}`);
  if (uv) for (let i = 0; i < pos.count; i++) out.push(`vt ${uv.getX(i).toFixed(5)} ${uv.getY(i).toFixed(5)}`);
  const idx = geo.index ? geo.index.array : [...Array(pos.count).keys()];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] + vOff, b = idx[i + 1] + vOff, c = idx[i + 2] + vOff;
    out.push(uv ? `f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c}` : `f ${a}//${a} ${b}//${b} ${c}//${c}`);
  }
  vOff += pos.count;
  console.log(name, pos.count, 'verts', idx.length / 3, 'tris');
}
writeFileSync('build/shell.obj', out.join('\n'));
console.log('wrote build/shell.obj');
