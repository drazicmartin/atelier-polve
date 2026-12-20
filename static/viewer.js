import * as T from "/three/three.module.min.js";
import { cutFleece, fitPocket } from "./garment.js";
import { fleece, fluff, tint } from "./fleece.js";
import { zippers } from "./zippers.js";
import { cutHood } from "./hood.js";
import { paint, zoneAt } from "./render.js";

export function createViewer(photo, pick, product) {
  const hood = product.id === "capuche";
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

  const materials = fleece(hood);
  function add(zone, mesh) {
    mesh.userData.zone = zone;
    model.add(mesh);
  }
  const density = { value: 1 };
  const panels = [];
  const sew = (zone, surface) => {
    const mesh = new T.Mesh(surface, materials[zone]);
    const fibers = fluff(mesh, density);
    panels.push({ surface, fibers, full: surface.index });
    add(zone, mesh);
  };
  if (hood) cutHood(sew, add);
  else {
    cutFleece(sew);
    const chest = model.children.filter(m => [0, 3].includes(m.userData.zone));
    const trim = fitPocket(chest, sew);
    zippers(trim, add);
  }

  const ray = new T.Raycaster();
  function hit(x, y) {
    ray.setFromCamera({ x, y }, camera);
    return ray.intersectObjects(model.children, false)[0]?.object.userData.zone;
  }
  const stage = photo.closest("#model");
  const flip = document.querySelector('[data-do="flip"]');
  const label = flip.querySelector("span");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let drag, frame, turn, returnTimer, detailTimer, fence;
  let size = 0, missed = 0, slow = false;
  let live = false, painted;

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
    const { x, y } = model.rotation;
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
      model.rotation.set(turn.tilt * (1 - ease), turn.from + turn.delta * ease, 0);
      if (t >= 1) {
        model.rotation.set(0, turn.back ? Math.PI : 0, 0);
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
    const { x, y } = model.rotation;
    const extent = hood
      ? 604 * Math.cos(x) + 390 * Math.abs(Math.sin(x))
      : 565 * Math.cos(x) + Math.abs(Math.sin(x)) *
        (503 * Math.abs(Math.sin(y)) + 58 * Math.abs(Math.cos(y))) + 87;
    camera.zoom = 655 / Math.max(655, extent);
    density.value = canvas.width * camera.zoom / 1310;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    if (hood) stage.classList.add("ready");
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }

  function rotate(dx, dy) {
    clearTimeout(returnTimer);
    turn = null;
    showModel(true);
    model.rotation.y += dx;
    model.rotation.x = T.MathUtils.clamp(model.rotation.x + dy, -Math.PI / 2, Math.PI / 2);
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
    const rect = (live || hood ? canvas : photo).getBoundingClientRect();
    const u = (e.clientX - rect.left) / rect.width;
    const v = (e.clientY - rect.top) / rect.height;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return;
    const zone = live || hood ? hit(2 * u - 1, 1 - 2 * v) : zoneAt(u, v);
    if (zone >= 0) pick(zone, e.clientX, e.clientY);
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
    product.name + " 3D · Faites glisser ou utilisez les flèches pour tourner";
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
    update(colors) {
      if (painted && colors.every((color, i) => color === painted[i])) return;
      if (painted && !hood) paint(photo, colors);
      painted = [...colors];
      colors.forEach((c, i) => tint(materials[i], c));
      invalidate();
    },
  };
}
