import * as T from "/three/three.module.min.js";
import { palette } from "./product.mjs";

// A neutral swatch sampled from the fleece, mirrored across tile edges.
async function fabric() {
  const image = new Image();
  image.src = "/polaire.png";
  await image.decode();
  const tile = document.createElement("canvas");
  tile.width = tile.height = 192;
  const ctx = tile.getContext("2d");
  ctx.drawImage(image, 385, 810, 192, 192, 0, 0, 192, 192);
  const pixels = ctx.getImageData(0, 0, 192, 192);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4)
    d[i] = d[i + 1] = d[i + 2] = 197 + (d[i + 1] - 65) * 1.6;
  ctx.putImageData(pixels, 0, 0);
  const tex = new T.CanvasTexture(tile);
  tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
const cloth = await fabric();

export function createViewer(photo, pick) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  const canvas = renderer.domElement;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-735, 735, 735, -735, 1, 5000);
  camera.position.z = 2200;
  const model = new T.Group();
  model.rotation.x = 0.21;
  scene.add(model, new T.HemisphereLight(0xfffaf5, 0xe6d6cc, 1.9));
  const key = new T.DirectionalLight(0xfff9ee, 2.4);
  key.position.set(-4, 7, 6);
  scene.add(key);
  const materials = palette.slice(0, 5).map(
    () =>
      new T.MeshStandardMaterial({
        map: cloth,
        bumpMap: cloth,
        bumpScale: 2.4,
        roughness: 1,
        side: T.DoubleSide,
      }),
  );
  function add(geometry, material, zone, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.userData.zone = zone;
    model.add(mesh);
    return mesh;
  }
  // Horizontal sections in reference image units: height, radii, lateral offset.
  function loft(zone, profile, side = 0, repeat = 10, exponent = 0.78) {
    const curve = new T.CatmullRomCurve3(
      profile.map(([y, w, r]) => new T.Vector3(y, w, r)),
    );
    const columns = 128,
      rows = (profile.length - 1) * 6;
    const points = [],
      uv = [],
      indices = [],
      shading = [];
    const shape = (v) => Math.sign(v) * Math.pow(Math.abs(v), exponent);
    for (let i = 0; i <= rows; i++) {
      const t = i / rows,
        k = Math.min(profile.length - 2, Math.floor(t * (profile.length - 1)));
      const center = T.MathUtils.lerp(
        profile[k][3] || 0,
        profile[k + 1][3] || 0,
        t * (profile.length - 1) - k,
      );
      const { x: y, y: w, z: r } = curve.getPoint(t);
      for (let j = 0; j <= columns; j++) {
        const a = (2 * Math.PI * j) / columns,
          u = shape(Math.sin(a)),
          v = shape(Math.cos(a));
        const fold =
          Math.sin(11 * a + y * 0.006) * 3 +
          Math.sin(17 * a - y * 0.009) * 2 +
          Math.cos(6 * a + y * 0.018) * 3;
        const ripple = Math.min(1, w / 90) * fold;
        // Shade the inside of the neck, cuffs and hem.
        const shade =
          zone === 3
            ? 0.22 + 0.78 * Math.min(1, t * 3)
            : zone === 1 || zone === 2
              ? 1 - 0.72 * Math.max(0, 1 + (t - 1) * 12)
              : 1;
        shading.push(shade, shade, shade);
        points.push(
          side * center + u * (w + ripple),
          620 - y + 3 * Math.sin(5 * a),
          v * (r + ripple),
        );
        uv.push(
          (j / columns) * repeat,
          1 -
            (zone === 3
              ? t * 1.8
              : (t * (profile.at(-1)[0] - profile[0][0])) / 194),
        );
        const n = i * (columns + 1) + j;
        if (i && j)
          indices.push(
            n - columns - 2,
            n - 1,
            n,
            n - columns - 2,
            n,
            n - columns - 1,
          );
      }
    }
    const geo = new T.BufferGeometry();
    geo.setIndex(indices);
    materials[zone].vertexColors = true;
    geo.setAttribute("color", new T.Float32BufferAttribute(shading, 3));
    geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    add(geo, materials[zone], zone);
  }
  loft(0, [
    [143, 155, 122],
    [171, 250, 151],
    [224, 358, 172],
    [291, 408, 171],
    [380, 374, 171],
    [495, 324, 169],
    [689, 326, 163],
    [735, 329, 165],
  ]);
  loft(1, [
    [731, 329, 165],
    [744, 330, 166],
    [910, 345, 173],
    [1110, 362, 183],
    [1175, 355, 177],
    [1190, 350, 175],
    [1212, 350, 174],
    [1221, 339, 164],
    [1213, 330, 155],
  ]);
  loft(
    3,
    [
      [150, 145, 111],
      [47, 143, 109],
      [31, 151, 119],
      [28, 166, 131],
      [40, 173, 136],
      [149, 184, 147],
      [175, 180, 144],
      [186, 167, 134],
    ],
    0,
    6,
    0.94,
  );
  for (const s of [-1, 1]) {
    loft(
      0,
      [
        [207, 15, 20, 302],
        [227, 62, 88, 309],
        [280, 107, 137, 311],
        [326, 120, 143, 312],
        [393, 116, 132, 325],
      ],
      s,
      4,
      0.95,
    );
    loft(
      2,
      [
        [380, 115, 131, 327],
        [450, 119, 132, 348],
        [620, 117, 127, 398],
        [776, 110, 118, 445],
        [910, 105, 114, 470],
        [1060, 99, 107, 498],
        [1130, 97, 102, 509],
        [1174, 84, 89, 509],
        [1182, 81, 84, 509],
        [1218, 81, 84, 509],
        [1226, 72, 76, 509],
        [1218, 64, 69, 509],
      ],
      s,
      4,
      0.96,
    );
  }
  // Curved patch pocket and zip hardware.
  const patch = new T.PlaneGeometry(218, 266, 48, 48);
  const attr = patch.attributes.position;
  function depth(x) {
    return 173 * Math.pow(1 - Math.pow(x / 335, 2.56), 0.39);
  }
  for (let i = 0; i < attr.count; i++) {
    const x = attr.getX(i),
      y = attr.getY(i);
    const edge = Math.min(109 - Math.abs(x), 133 - Math.abs(y));
    attr.setZ(
      i,
      depth(x + 168) + Math.min(16, edge * 2) + Math.sin(y * 0.08) * 1.8,
    );
  }
  patch.computeVertexNormals();
  add(patch, materials[4], 4, 168, 136);
  const brass = new T.MeshStandardMaterial({
    color: 0xd9a45a,
    metalness: 0.35,
    roughness: 0.36,
  });
  const tape = new T.MeshStandardMaterial({ color: 0x382319 });
  function cord(points, width, mat, zone) {
    add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
        64,
        width,
        8,
      ),
      mat,
      zone,
    );
  }
  cord(
    [
      [0, 585, 139],
      [0, 466, 151],
      [0, 396, 176],
      [0, 132, 175],
    ],
    8,
    tape,
    0,
  );
  cord(
    [
      [0, 585, 146],
      [0, 466, 158],
      [0, 396, 183],
      [0, 132, 182],
    ],
    3,
    brass,
    0,
  );
  add(new T.BoxGeometry(18, 31, 16), brass, 3, 0, 562, 155);
  add(new T.TorusGeometry(19, 3, 10, 40), brass, 3, 0, 532, 167);
  const zip = Array.from({ length: 16 }, (_, i) => [
    78 + i * 12,
    211,
    depth(78 + i * 12) + 19,
  ]);
  cord(zip, 6, tape, 4);
  cord(
    zip.map(([x, y, z]) => [x, y, z + 5]),
    2,
    brass,
    4,
  );
  add(new T.BoxGeometry(34, 9, 8), brass, 4, 91, 209, 198);

  const ray = new T.Raycaster();
  function hit(x, y) {
    ray.setFromCamera({ x, y }, camera);
    return ray.intersectObjects(model.children, false)[0]?.object.userData.zone;
  }
  const anchors = [
    [-161, 144, 167],
    [0, -323, 183],
    [-455, -128, 125],
    [94, 509, 132],
    [161, 99, 187],
  ];
  function draw() {
    renderer.render(scene, camera);
    document.querySelectorAll("#pins button").forEach((pin, i) => {
      const p = new T.Vector3(...anchors[i])
        .applyMatrix4(model.matrixWorld)
        .project(camera);
      pin.hidden = model.matrixWorld.elements[10] < 0.24 || hit(p.x, p.y) !== i;
      pin.style.left = (p.x + 1) * 50 + "%";
      pin.style.top = (1 - p.y) * 50 + "%";
    });
  }
  function rotate(dx, dy) {
    model.rotation.order = "XYZ";
    model.rotation.y += dx;
    model.rotation.x = T.MathUtils.clamp(
      model.rotation.x + dy,
      -Math.PI / 2,
      Math.PI / 2,
    );
    draw();
  }
  let drag;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, moved: false };
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag = { x: e.clientX, y: e.clientY, moved: true };
    rotate((dx * 5) / canvas.clientWidth, (dy * 4) / canvas.clientHeight);
  };
  canvas.onpointercancel = () => (drag = null);
  canvas.onpointerup = (e) => {
    if (drag && !drag.moved) {
      const zone = hit(
        (2 * e.offsetX) / canvas.clientWidth - 1,
        1 - (2 * e.offsetY) / canvas.clientHeight,
      );
      if (zone != null) pick(zone, e.clientX, e.clientY);
    }
    drag = null;
  };
  canvas.onkeydown = (e) => {
    const dir = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (dir) {
      e.preventDefault();
      rotate(dir[0] * 0.25, dir[1] * 0.25);
    }
  };
  canvas.tabIndex = 0;
  canvas.ariaLabel =
    "Polaire 3D · Faites glisser ou utilisez les flèches pour tourner";
  photo.replaceWith(canvas);
  canvas.parentElement.classList.add("live");
  document.querySelector("#hint").textContent =
    "Glissez pour tourner · + pour colorer";
  new ResizeObserver(() => {
    const size = Math.min(
      1800,
      Math.ceil(canvas.clientWidth * Math.max(devicePixelRatio, 1.5)),
    );
    if (size) {
      renderer.setSize(size, size, false);
      draw();
    }
  }).observe(canvas);
  return {
    reset() {
      model.rotation.set(0.21, 0, 0);
    },
    update(colors) {
      colors.forEach((c, i) => materials[i].color.set(palette[c]));
      draw();
    },
  };
}
