import * as T from "/three/three.module.min.js";

// Two rows of offset teeth, dark woven tape, brass slider and pulls.
export function zippers({ front, pocket }, add) {
  const tape = new T.MeshBasicMaterial({ color: 0x351b0e });
  const brass = new T.MeshPhongMaterial({
    color: 0xb77b38, specular: 0xffe6a3, shininess: 28,
  });
  const antique = new T.MeshPhongMaterial({
    color: 0x79502a, specular: 0xffca71, shininess: 18,
  });
  function piece(zone, shape, mat, origin, x, y, z) {
    const mesh = new T.Mesh(shape, mat);
    mesh.position.copy(origin).add(new T.Vector3(x, y, z));
    add(zone, mesh);
    return mesh;
  }
  function ring(zone, origin, x, y, z, radius, gauge) {
    return piece(zone, new T.TorusGeometry(radius, gauge, 12, 56), brass, origin, x, y, z);
  }
  function track(zone, section, start, end) {
    const count = Math.ceil((end - start) / 9);
    const knots = Array.from({ length: count + 1 }, (_, i) =>
      section(T.MathUtils.lerp(start, end, i / count)),
    );
    const path = new T.CatmullRomCurve3(knots);
    add(zone, new T.Mesh(new T.TubeGeometry(path, count * 2, 7.3, 12), tape));
    const n = Math.round(path.getLength() / 1.94);
    const teeth = new T.InstancedMesh(new T.BoxGeometry(4.5, 1.85, 2.7), antique, n);
    const pose = new T.Object3D();
    const axis = new T.Vector3(0, -1, 0);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      pose.position.copy(path.getPointAt(t));
      pose.quaternion.setFromUnitVectors(axis, path.getTangentAt(t));
      pose.translateX(i % 2 ? 1.9 : -1.9);
      pose.position.z += 7.3;
      pose.updateMatrix();
      teeth.setMatrixAt(i, pose.matrix);
    }
    add(zone, teeth);
  }
  track(3, front, 114, 243);
  track(0, front, 243, 485);
  track(4, pocket, 92, 286);
  piece(0, new T.BoxGeometry(12, 5, 6), antique, front(485), 0, 0, 6);

  const slider = front(132);
  piece(3, new T.BoxGeometry(18, 24, 9), antique, slider, 0, 1, 10);
  piece(3, new T.BoxGeometry(13, 19, 3), tape, slider, 0, 0, 15);
  piece(3, new T.CapsuleGeometry(3.2, 13), brass, slider, 0, 3, 19);
  ring(3, slider, 0, -7, 18, 8, 1.8).scale.y = 1.75;
  ring(3, slider, 0, -41, 22, 20, 2.65).rotation.x = 0.13;

  const tab = pocket(113);
  piece(4, new T.BoxGeometry(25, 12, 8), antique, tab, 0, 0, 10);
  piece(4, new T.BoxGeometry(19, 6, 4), tape, tab, 0, 0, 15);
  ring(4, tab, -1, 0, 18, 6, 1.7).scale.x = 2.35;
  ring(4, tab, -21, -2, 18, 5, 1.6);
}
