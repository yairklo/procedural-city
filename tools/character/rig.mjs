// Loads the character's skeleton, meshes and clips in Node (no textures, no WebGL), so motion
// can be measured and tested without a browser. Used by the tests and by measure scripts.
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function loadRig(path = new URL('../../public/models/character.glb', import.meta.url)) {
  const b = readFileSync(path);
  const n = b.readUInt32LE(12);
  const json = JSON.parse(b.toString('utf8', 20, 20 + n));
  // Drop the pictures: Node has no image decoder. Materials keep their names.
  delete json.images; delete json.textures; delete json.samplers;
  json.materials = json.materials.map((m) => ({ name: m.name }));
  for (const key of ['extensionsUsed', 'extensionsRequired']) json[key] = json[key]?.filter((e) => e !== 'EXT_texture_webp');
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const rest = b.subarray(20 + n);
  const head = Buffer.alloc(20);
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + text.length + rest.length, 8);
  head.writeUInt32LE(text.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  const glb = Buffer.concat([head, text, rest]);
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  globalThis.self ??= globalThis;
  return loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '');
}
