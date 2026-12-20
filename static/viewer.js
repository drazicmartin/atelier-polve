import * as T from "/three/three.module.min.js";
import { cutFleece, fitPocket } from "./garment.js";
import { fleece, fluff, tint } from "./fleece.js";
import { zippers } from "./zippers.js";
import { cutHood } from "./hood.js";
import { poses } from "./outfit.mjs";

// Raise the back of the neck warmer over the shoulders when it is worn.
// Keep the original cut for side-by-side comparisons.
function fitShoulders(group, worn) {
  const band = group.children.find((mesh) => mesh.userData.zone === 2);
  const geometry = band.geometry;
  const position = geometry.attributes.position;
  geometry.userData.flat ??= position.array.slice();
  for (let i = 0; i < position.count; i++) {
    const height = geometry.userData.flat[i * 3 + 1];
    const lift = T.MathUtils.smoothstep(-height, 70, 510) *
      (1 - T.MathUtils.smoothstep(position.getZ(i), 65, 315));
    const rise = 136 + 24 * T.MathUtils.smoothstep(Math.abs(position.getX(i)), 40, 300);
    position.setY(i, height + (worn ? rise * lift : 0));
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

export function createViewer(photo, pick, items, name, frontHit) {
  const pair = items.length === 2;
  const hood = items[0].product === "capuche";
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  const gl = renderer.getContext();
  const canvas = renderer.domElement;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-655, 655, 655, -655, 1, 5000);
  camera.position.z = 2200;
  const model = new T.Group();
  scene.add(model, new T.HemisphereLight(0xfffaf5, 0x98725a, 1.65));
  const key = new T.DirectionalLight(0xfff4dd, 3.2);
  key.position.set(-4, 6, 6);
  const rim = new T.DirectionalLight(0xfff8ec, 2.4);
  rim.position.set(6, 2, -3);
  scene.add(key, rim);

  const density = { value: 1 };
  const panels = [];
  let layout;
  const garments = items.map(({ product }, index) => {
    const group = new T.Group();
    model.add(group);
    const materials = fleece(product === "capuche");
    function add(zone, mesh) {
      mesh.userData = { index, zone };
      group.add(mesh);
    }
    function sew(zone, surface) {
      const mesh = new T.Mesh(surface, materials[zone]);
      const fibers = fluff(mesh, density);
      panels.push({ surface, fibers, full: surface.index });
      add(zone, mesh);
    }
    if (product === "capuche") cutHood(sew, add);
    else {
      cutFleece(sew);
      const chest = group.children.filter(m => [0, 3].includes(m.userData.zone));
      const trim = fitPocket(chest, sew);
      zippers(trim, add);
    }
    return { group, materials };
  });

  const ray = new T.Raycaster();
  const targets = garments.flatMap(({ group }) => group.children);
  function hit(x, y) {
    ray.setFromCamera({ x, y }, camera);
    return ray.intersectObjects(targets, false)[0]?.object.userData;
  }
  const stage = photo.closest("#model");
  const flip = document.querySelector('[data-do="flip"]');
  const label = flip.querySelector("span");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let drag, frame, turn, returnTimer, detailTimer, fence;
  let size = 0, missed = 0, slow = false;
  let live = false, painted;
  const rotation = new T.Euler();

  function showModel(enabled) {
    if (enabled === live) return;
    live = enabled;
    stage.classList.toggle("rotating", enabled);
    label.textContent = enabled ? "Vue de face" : "Voir le dos";
  }

  function schedule() {
    frame ??= requestAnimationFrame(draw);
  }

  function invalidate() {
    // A resize or new dye during the final frame needs a fresh front view.
    if (turn?.finished) turn.finished = false;
    schedule();
  }

  // Settle along the shortest arc, even after several full revolutions.
  // Only start blending once the silhouettes are registered.
  function face(back) {
    clearTimeout(returnTimer);
    const { x, y } = rotation;
    const target = back ? Math.PI : 0;
    const delta = Math.atan2(Math.sin(target - y), Math.cos(target - y));
    const distance = Math.hypot(delta, x);
    const duration = reduced.matches || distance < 0.01 ? 0 : 360 + 140 * distance;
    turn = { from: y, tilt: x, delta, duration, back };
    if (back) showModel(true);
    schedule();
  }

  function returnSoon(delay) {
    clearTimeout(returnTimer);
    if (live) returnTimer = setTimeout(() => face(false), delay);
  }

  function draw(now) {
    frame = null;
    // Keep at most one frame on the GPU. An older angle must never be
    // waiting to be presented while the browser is fading in the photo.
    if (fence) {
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
        if (++missed === 3) slow = true;
        schedule();
        return;
      }
      missed = 0;
      gl.deleteSync(fence);
      fence = null;
    }
    if (turn?.finished) {
      showModel(false);
      turn = null;
      return;
    }
    if (turn) {
      turn.start ??= now;
      const t = turn.duration ? (now - turn.start) / turn.duration : 1;
      const ease = T.MathUtils.smootherstep(t, 0, 1);
      rotation.set(turn.tilt * (1 - ease), turn.from + turn.delta * ease, 0);
      if (t >= 1) {
        rotation.set(0, turn.back ? Math.PI : 0, 0);
        if (turn.back) {
          turn = null;
          returnSoon(3000);
        } else {
          turn.finished = true;
          schedule();
        }
      } else schedule();
    }
    // Slow renderers can reuse every other row of the mesh while turning.
    // Restore full detail for the last frame and the photo blend.
    const preview = slow && (detailTimer || (turn && !turn.finished));
    const resolution = preview ? Math.min(576, size) : size;
    if (resolution && resolution !== canvas.width) renderer.setSize(resolution, resolution, false);
    for (const { surface, fibers, full } of panels) {
      surface.setIndex(preview ? surface.userData.coarse : full);
      fibers.visible = !preview;
    }
    // Keep the near wrist in frame when tilting a three-quarter view.
    const { x, y } = rotation;
    const extent = pair ? (layout === "worn" ? 605 * Math.cos(x) + 455 * Math.abs(Math.sin(x)) : 655)
      : hood
      ? 604 * Math.cos(x) + 390 * Math.abs(Math.sin(x))
      : 565 * Math.cos(x) + Math.abs(Math.sin(x)) *
        (503 * Math.abs(Math.sin(y)) + 58 * Math.abs(Math.cos(y))) + 87;
    camera.zoom = 655 / Math.max(655, extent);
    density.value = canvas.width * camera.zoom / 1310;
    camera.updateProjectionMatrix();
    // In the side-by-side view each piece turns about its own centre.
    if (layout === "separate") {
      model.rotation.set(0, 0, 0);
      for (const { group } of garments) group.rotation.copy(rotation);
    } else {
      model.rotation.copy(rotation);
      for (const { group } of garments) group.rotation.set(0, 0, 0);
    }
    renderer.render(scene, camera);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }

  function rotate(dx, dy) {
    clearTimeout(returnTimer);
    turn = null;
    showModel(true);
    rotation.y += dx;
    rotation.x = T.MathUtils.clamp(rotation.x + dy, -Math.PI / 2, Math.PI / 2);
    schedule();
  }

  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    clearTimeout(returnTimer);
    turn = null;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, moved: false };
  };
  canvas.onpointermove = (e) => {
    if (!drag || !e.isPrimary) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag = { x: e.clientX, y: e.clientY, moved: true };
    clearTimeout(detailTimer);
    detailTimer = setTimeout(() => {
      detailTimer = null;
      if (slow) schedule();
    }, 140);
    rotate((dx * 5) / canvas.clientWidth, (dy * 4) / canvas.clientHeight);
  };
  canvas.onlostpointercapture = () => {
    drag = null;
    returnSoon(420);
  };
  canvas.onpointerup = (e) => {
    if (!e.isPrimary || !drag || drag.moved) return;
    const rect = (live ? canvas : photo).getBoundingClientRect();
    const u = (e.clientX - rect.left) / rect.width;
    const v = (e.clientY - rect.top) / rect.height;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return;
    const target = live ? hit(2 * u - 1, 1 - 2 * v) : frontHit(u, v);
    if (target) pick(target, e.clientX, e.clientY);
  };
  canvas.onkeydown = (e) => {
    const dir = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0],
      ArrowUp: [0, -1], ArrowDown: [0, 1],
    }[e.key];
    if (dir) {
      e.preventDefault();
      rotate(dir[0] * 0.25, dir[1] * 0.25);
      returnSoon(750);
    }
  };

  canvas.tabIndex = 0;
  canvas.className = "orbit";
  canvas.ariaLabel =
    name + " 3D · Faites glisser ou utilisez les flèches pour tourner";
  photo.tabIndex = -1;
  photo.setAttribute("aria-hidden", "true");
  photo.after(canvas);
  stage.classList.add("live");
  flip.hidden = false;
  document.querySelector("#hint").textContent = "Glissez pour tourner";
  new ResizeObserver(() => {
    size = Math.min(1600, Math.ceil(canvas.clientWidth * Math.max(devicePixelRatio, 1.5)));
    if (size) invalidate();
  }).observe(canvas);

  return {
    reset: () => face(false),
    flip: () => face(!live),
    update(pose) {
      const key = items.map(({ colors }) => colors.join(",")).join("/");
      if (key === painted && pose === layout) return;
      if (layout !== pose) {
        layout = pose;
        garments.forEach(({ group }, i) => {
          const { x, y, scale, depth = scale } = poses[pose][i];
          group.position.set(x, y, 0);
          group.scale.set(scale, scale, depth);
          if (pair && items[i].product === "capuche") fitShoulders(group, pose === "worn");
        });
      }
      painted = key;
      items.forEach(({ colors }, i) => {
        colors.forEach((c, zone) => tint(garments[i].materials[zone], c));
      });
      invalidate();
    },
  };
}
