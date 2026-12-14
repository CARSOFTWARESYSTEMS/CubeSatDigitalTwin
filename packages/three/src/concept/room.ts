// The room around the hardware (scripts/concept-plates/room.py): a generic integration room, rendered once as a full sphere.
// The engine's studio keeps its place and its controls; only what it is made of changes here. Metal and cell glass reflect
// the room's lamps, and behind the hardware the same room is seen out of focus instead of an empty colour.
import { BackSide, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, type MeshLambertMaterial, type Texture, type WebGLRenderer } from "three";
import type { Lighting, Setting } from "../cinema/light";
import type { Studio } from "../cinema/props/studio";
import { loadPictures, picture } from "./pictures";

export const ROOM = ["room-light", "room-back"] as const;
const READ = /* glsl */ `uniform sampler2D room; vec3 roomAt(vec3 d) { vec3 e = textureLod(room, vec2(0.5 + atan(d.x, -d.z) / 6.2831853, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.14159265), 0.0).rgb; e *= e; return e / max(1.0 - e, 0.012); }`;

/** Loads the room and puts it into the engine's studio. Without it the studio stays as it is. */
export async function furnish(gl: WebGLRenderer, light: Lighting, studio: Studio, stillHere: () => boolean) {
  await loadPictures(ROOM, 1); const lamp = picture("room-light"), back = picture("room-back"); if (!stillHere() || !(lamp.image as ImageBitmap | null)?.width || (lamp.image as ImageBitmap).width < 64 || (back.image as ImageBitmap).width < 64) return null;
  const maps = (light as unknown as { maps: Record<Setting, Texture> }).maps, pm = new PMREMGenerator(gl), geo = new SphereGeometry(10, 64, 32), s = new Scene();
  const mat = new ShaderMaterial({ side: BackSide, toneMapped: false, uniforms: { room: { value: lamp } }, vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: `varying vec3 d; ${READ} void main() { gl_FragColor = vec4(min(roomAt(normalize(d)) * 0.95, vec3(11.0)), 1.0); }` });
  s.add(new Mesh(geo, mat)); const target = pm.fromScene(s, 0.004), was = maps.studio; maps.studio = target.texture; was.dispose(); mat.dispose(); geo.dispose(); pm.dispose();
  const wall = (studio as unknown as { back: Mesh<SphereGeometry, ShaderMaterial> }).back, old = wall.material, share = { value: 0 };
  wall.material = new ShaderMaterial({
    uniforms: { ...old.uniforms, room: { value: back }, uShare: share }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: "varying vec2 p; varying vec3 ray; void main() { p = position.xy; vec4 v = inverse(projectionMatrix) * vec4(p, 1.0, 1.0); ray = transpose(mat3(viewMatrix)) * (v.xyz / v.w); gl_Position = vec4(p, 0.0, 1.0); }",
    // Dimmed towards the edges, where the titles stand.
    fragmentShader: `varying vec2 p; varying vec3 ray; uniform float k, aspect, uShare; uniform vec2 c; ${READ}
      void main() { vec2 d = (p - c) * vec2(max(1.0, aspect), max(1.0, 1.0 / aspect)) * vec2(0.62, 1.0); float r = length(d); vec3 plain = mix(vec3(0.0195, 0.0345, 0.0660), vec3(0.0016, 0.0026, 0.0052), smoothstep(0.0, 1.35, r));
        vec3 o = roomAt(normalize(ray)) * vec3(0.86, 0.95, 1.06) * 1.7 * mix(1.0, 0.34, smoothstep(0.25, 1.35, r)); o /= 1.0 + 1.5 * max(o.r, max(o.g, o.b)); gl_FragColor = vec4(mix(plain, o, uShare) * k, 1.0); }`,
  });
  old.dispose(); share.value = 1;
  (studio as unknown as { ground: Mesh<SphereGeometry, MeshLambertMaterial> }).ground.material.color.set("#23272c");
  return () => target.dispose();
}
