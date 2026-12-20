import * as T from "/three/three.module.min.js";
import { N, map, light, dyes, hoodFront } from "./render.js";

function texture(data, size, format) {
  const tex = new T.DataTexture(data, size, size, format);
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Wrap a large, unbroken piece of the lower panel. Cross-fade only the
// overlap, retaining the scale and direction of the curls at the join.
function swatch() {
  const size = 384;
  const tile = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = T.MathUtils.smoothstep(y, 0, 40);
    for (let x = 0; x < size; x++) {
      const u = T.MathUtils.smoothstep(x, 0, 40);
      const i = (759 + y) * N + 411 + x;
      const row = (k) => x < 40 ? T.MathUtils.lerp(light[k + size], light[k], u) : light[k];
      tile[y * size + x] = y < 40 ? T.MathUtils.lerp(row(i + size * N), row(i), v) : row(i);
    }
  }
  const tex = texture(tile, size, T.RedFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}

const vertexShader = `
  attribute float shade;
  varying vec2 weave;
  varying vec3 point, localNormal, viewNormal;
  varying float occlusion;

  void main() {
    point = vec3(position.x, 620.0 - position.y, position.z);
    weave = uv;
    localNormal = normal;
    viewNormal = normalMatrix * normal;
    occlusion = shade;

    // Displace in garment space so adjacent pattern pieces stay sewn.
    vec3 seed = floor(position * 0.1 + 0.51);
    vec3 nap = fract(sin(mat3(12.7, 45.3, 92.4, 33.3, 76.1, 21.3, 61.2, 27.1, 10.1) * seed) * 4375.5);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position + (nap - 0.5) * 2.8, 1.0);
  }
`;

const fragmentShader = `
  uniform sampler2D reference, pile;
  uniform vec3 dye, shadow, highlight;
  uniform float zone;
  varying vec2 weave;
  varying vec3 point, localNormal, viewNormal;
  varying float occlusion;

  float soft(float d, float w) {
    return 1.0 - smoothstep(0.0, w, abs(d));
  }
  float pocketDistance(vec2 p) {
    vec2 d = abs(p - vec2(186.0, 488.0)) - vec2(89.0 - (p.y-485.0)*0.03, 114.0);
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 19.0;
  }
  void main() {
    vec3 n = normalize(viewNormal);
    float inside = smoothstep(0.0, 0.28, -n.z);
    n = n.z < 0.0 ? -n : n;
    vec3 cut = normalize(localNormal);
    float x = point.x, y = point.y;
    vec2 uv = weave + vec2(82.0, 139.0) * zone;
    uv += 8.0 * sin(point.xy * 0.019 + point.z * 0.011);
    #ifdef HOOD
    uv *= 0.62;
    #else
    if (zone == 2.0) uv.y += x < 0.0 ? 147.0 : 0.0;
    else uv.y += point.z < 0.0 ? 212.0 : 0.0;
    #endif
    float loops = texture2D(pile, uv / 384.0, -0.45).r * 255.0 - 116.0;
    vec2 sampleAt = (point.xy + vec2(626.0, 0.0)) / 1254.0;
    vec3 detail = texture2D(reference, sampleAt, -0.45).rgb;
    float matchZone = soft(detail.g * 255.0 - (zone + 1.0) * 40.0, 12.0);
    float captured = detail.r * 255.0 - 116.0;

    #ifdef HOOD
    // The lining visible through the opening is the reverse of the back
    // panel. Never project its studio shadows onto the outside of the back.
    float width = 246.0 - 42.0 * smoothstep(580.0, 810.0, y);
    float opening = length(vec2(x / width, min(0.0, y - 445.0) / 291.0));
    float lining = inside * smoothstep(25.0, 165.0, -point.z)
      * (1.0 - smoothstep(0.78, 0.98, opening));
    float front = smoothstep(30.0, 185.0, point.z) * (1.0 - inside);
    if (zone == 0.0) front *= smoothstep(1.0, 1.10, opening);
    float weight = matchZone * max(front, lining) * smoothstep(0.08, 0.64, abs(cut.z));
    float cavity = zone == 0.0 ? 0.44 + 0.24 * smoothstep(165.0, 540.0, y)
      + 0.13 * smoothstep(-160.0, 200.0, point.z) : 0.42;
    float contact = mix(occlusion * mix(1.0, cavity, inside), detail.b, weight);
    if (zone == 0.0) {
      // Project the curls onto the three principal planes of the hood so
      // they keep their shape even where the fabric turns under the brow.
      vec3 p = point * 0.62 + 3.0 * sin(point.zxy * 0.034);
      vec3 w = pow(abs(cut), vec3(5.0));
      w /= w.x + w.y + w.z;
      vec3 samples = vec3(texture2D(pile, p.zy / 384.0, -0.45).r,
                          texture2D(pile, p.xz / 384.0, -0.45).r,
                          texture2D(pile, p.xy / 384.0, -0.45).r);
      loops = dot(samples, w) * 255.0 - 116.0;
    }
    float nap = mix(loops * 1.08, captured, weight);
    #else
    // Use the photograph as a second UV set only on its own front panel.
    // Neither texture depends on the camera. The sides, backs and returns
    // use arc-length UVs where the photograph would be foreshortened.
    float weight = smoothstep(0.33, 0.86, abs(cut.z)) * smoothstep(12.0, 95.0, point.z) * matchZone;
    float contact = occlusion * (1.0 - inside * 0.77);
    if (zone == 0.0 && point.z > 0.0) {
      float dist = pocketDistance(point.xy);
      contact *= 1.0 - 0.24 * soft(dist, 19.0) * smoothstep(42.0, 100.0, point.z);
      weight *= smoothstep(0.0, 14.0, dist);
    }
    if ((zone == 0.0 || zone == 3.0) && point.z > 100.0) {
      float tape = length(vec2(x, max(0.0, y - 486.0)));
      float pull = 18.0 * soft(y - 170.0, 55.0);
      weight *= smoothstep(7.0 + pull, 20.0 + pull, tape);
      contact *= 1.0 - 0.4 * soft(tape, 18.0);
      if (zone == 3.0) contact *= 1.0 - 0.27 * soft(length(point.xy - vec2(2.0,176.0)) - 19.0, 10.0);
    }
    if (zone == 4.0) {
      weight *= smoothstep(7.0, 16.0, abs(y - 405.0));
      loops *= 1.22;
    }
    float nap = mix(loops, captured, weight);
    #endif
    vec3 fiber = dye + nap * (nap < 0.0 ? shadow : highlight);

    // Softbox, bounced fill and the soft grazing sheen of raised fleece.
    float key = dot(n, normalize(vec3(-0.49, 0.78, 0.71)));
    float fill = dot(n, normalize(vec3(0.84, 0.31, 0.45)));
    float diffuse = 0.77 + 0.23 * key + 0.12 * fill + 0.055 * n.z;
    float light = mix(diffuse, 1.0, 0.72 * weight);
    float fuzz = pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0);
    vec3 color = fiber * light * contact;
    color += (0.38 - dye * 0.32) * fuzz * contact * (0.65 + 0.35 * n.y);
    gl_FragColor = vec4(color, 1.0);
  }
`;

export function fleece(hood = false) {
  const front = hood ? hoodFront : { light, map };
  const channels = hood ? 4 : 2;
  const data = new Uint8Array(N * N * channels);
  for (let i = 0; i < map.length; i++) {
    data[i * channels] = front.light[i];
    data[i * channels + 1] = front.map[i] * 40;
    if (hood) data[i * channels + 2] = front.exposure[i];
  }
  const reference = texture(data, N, hood ? T.RGBAFormat : T.RGFormat);
  const pile = swatch();
  return Array.from({ length: hood ? 3 : 5 }, (_, zone) => new T.ShaderMaterial({
    defines: hood ? { HOOD: 1 } : {},
    side: T.DoubleSide,
    uniforms: {
      reference: { value: reference }, pile: { value: pile }, zone: { value: zone },
      dye: { value: new T.Vector3() }, shadow: { value: new T.Vector3() },
      highlight: { value: new T.Vector3() },
    },
    vertexShader, fragmentShader,
  }));
}

export function tint(material, color) {
  const { dye, shadow, highlight } = material.uniforms;
  [dye, shadow, highlight].forEach((uniform, i) =>
    uniform.value.fromArray(dyes[color][i]).divideScalar(255),
  );
}

// A sparse layer of short curls breaks up the hard outline at grazing
// angles. Reuse the panel attributes without drawing its triangle index.
export function fluff(mesh, density) {
  const curls = new T.BufferGeometry();
  for (const key of ["position", "normal", "shade"])
    curls.setAttribute(key, mesh.geometry.attributes[key]);
  const material = new T.ShaderMaterial({
    uniforms: { dye: mesh.material.uniforms.dye, density },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float shade;
      uniform vec3 dye;
      uniform float density;
      varying vec4 fiber;
      void main() {
        vec3 n = normalMatrix * normal;
        vec3 rand = fract(sin(position * 5.313 + normal.yzx * 34.73) * 4517.113);
        float edge = 1.0 - smoothstep(0.1, 0.42, abs(n.z));
        vec3 color = dye * shade * (0.79 + 0.46*rand.x + 0.13*n.y);
        fiber = vec4(color, edge * 0.55);
        vec3 drift = cross(normal, rand - 0.5) * 10.0;
        vec3 tip = position + drift + normal * (2.5 * rand.y - 0.8);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(tip, 1.0);
        gl_PointSize = density * (2.5 + 4.0 * rand.z);
      }
    `,
    fragmentShader: `
      varying vec4 fiber;
      void main() {
        float radius = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(fiber.rgb, fiber.a * (1.0 - smoothstep(0.16, 0.5, radius)));
      }
    `,
  });
  const fibers = new T.Points(curls, material);
  mesh.add(fibers);
  return fibers;
}
