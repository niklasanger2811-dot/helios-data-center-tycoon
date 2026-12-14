import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildModel } from "./models.js";
import { ITEMS } from "./data.js";

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "rgba(0,0,0,.55)");
  g.addColorStop(0.55, "rgba(0,0,0,.22)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill();
  const t = new THREE.CanvasTexture(c);
  return t;
}

/**
 * Render the real 3D models into small catalog stills.
 * Returns { typeId: dataURL }.
 */
export function generateThumbnails(types = Object.keys(ITEMS)) {
  const result = {};
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(256, 256);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;

    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
    const hemi = new THREE.HemisphereLight(0x9db5cf, 0x14181d, 1.35);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffe1b6, 3.6);
    key.position.set(2.4, 4.2, 3.2);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x8fc0f0, 2.0);
    fill.position.set(-3, 2.4, 2);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x7fb7ff, 2.4);
    rim.position.set(-2, 3.2, -3.5);
    scene.add(rim);
    const face = new THREE.DirectionalLight(0xd6e6ff, 1.5);
    face.position.set(0.5, 1.8, 5);
    scene.add(face);

    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.75,
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.008;
    scene.add(shadow);

    const box = new THREE.Box3();
    const sphere = new THREE.Sphere();

    for (const type of types) {
      const def = ITEMS[type];
      if (!def) continue;
      let group;
      try { group = buildModel(type); } catch (e) { console.warn("thumb model failed", type, e); continue; }
      scene.add(group);
      box.setFromObject(group);
      box.getBoundingSphere(sphere);
      const radius = Math.max(0.8, sphere.radius);
      const targetY = (box.min.y + box.max.y) * 0.48;
      const target = new THREE.Vector3(0, targetY, 0);
      const dir = new THREE.Vector3(0.72, 0.4, 1.0).normalize();
      const dist = (radius / Math.sin(THREE.MathUtils.degToRad(15))) * 0.92;
      cam.position.copy(target).addScaledVector(dir, dist);
      cam.lookAt(target);
      cam.near = Math.max(0.05, dist - radius * 2.4);
      cam.far = dist + radius * 3;
      cam.updateProjectionMatrix();

      const sx = Math.max(0.5, box.max.x - box.min.x);
      const sz = Math.max(0.5, box.max.z - box.min.z);
      shadow.scale.set(sx * 1.7, sz * 1.7, 1);
      shadow.position.set(0, 0.008, 0);
      shadowMat.opacity = 0.7;

      renderer.render(scene, cam);
      try { result[type] = renderer.domElement.toDataURL("image/png"); } catch { /* noop */ }

      scene.remove(group);
      group.traverse((o) => { if (o.isMesh) o.geometry?.dispose(); });
    }

    pmrem.dispose();
    renderer.dispose();
    shadowMat.map?.dispose();
  } catch (e) {
    console.warn("thumbnails unavailable", e);
    try { renderer?.dispose(); } catch { /* noop */ }
  }
  return result;
}
