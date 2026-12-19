import {
  AmbientLight, DirectionalLight, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Scene,
  SphereGeometry, TorusGeometry, WebGLRenderer,
} from "three";

export function createWorkspaceScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({
    canvas, alpha: true, antialias: true, powerPreference: "low-power",
    failIfMajorPerformanceCaveat: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 2, 0.1, 30);
  camera.position.set(0, 0, 8);
  const cluster = new Group();
  cluster.rotation.set(0.25, -0.41, -0.18);
  scene.add(cluster, new AmbientLight(0xa9dfff, 2.3));
  const key = new DirectionalLight(0xf4efff, 4);
  key.position.set(-3, 3, 4);
  scene.add(key);

  const nucleus = new IcosahedronGeometry(0.83, 0);
  const core = new MeshStandardMaterial({
    color: 0x4dc0bf, roughness: 0.33, metalness: 0.14, flatShading: true,
  });
  const rim = new MeshBasicMaterial({ color: 0xddfbff, wireframe: true, transparent: true, opacity: 0.34 });
  cluster.add(new Mesh(nucleus, core), new Mesh(nucleus, rim));
  const orbit = new TorusGeometry(1.43, 0.013, 6, 72);
  const satellite = new SphereGeometry(0.1, 12, 8);
  const materials = [0x68c9c8, 0x93a8ef, 0xc5e9ff].map(
    (color) => new MeshBasicMaterial({ color, transparent: true, opacity: 0.72 }),
  );
  for (const [index, material] of materials.entries()) {
    const ring = new Mesh(orbit, material);
    ring.rotation.set(0.5 + index * 0.79, 0.15 + index * 0.43, index * 0.14);
    const bead = new Mesh(satellite, material);
    const angle = 0.8 + index * 1.87;
    bead.position.set(Math.cos(angle) * 1.43, Math.sin(angle) * 1.43, 0);
    ring.add(bead);
    cluster.add(ring);
  }

  function draw(width: number, height: number) {
    if (width < 1 || height < 1) return false;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
    return true;
  }
  function dispose() {
    nucleus.dispose();
    orbit.dispose();
    satellite.dispose();
    core.dispose();
    rim.dispose();
    for (const material of materials) material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { draw, dispose };
}
