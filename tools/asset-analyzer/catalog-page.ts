import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VehicleLibrary, type LodId } from '@/assets/loaders/VehicleLibrary';
import { VehicleVisual } from '@/vehicles/VehicleVisual';

const q = new URLSearchParams(location.search);
const id = q.get('id') ?? 'regera', mode = q.get('mode') ?? 'views';
const W = 1920, H = 1080;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H); r.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(r.domElement); r.autoClear = false; r.setScissorTest(true);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9aa0a6);
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.02).texture;
const key = new THREE.DirectionalLight(0xffffff, 2); key.position.set(4, 8, 5); scene.add(key);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.7 })); scene.add(floor);
const lib = new VehicleLibrary('/'); await lib.loadIndex();
const ROLE: Record<string, number> = { paint: 0xff2020, glass: 0x30a0ff, glassRed: 0xff00ff, glassLight: 0x00ffff, tire: 0x111111, rim: 0xffd000, rimCarbon: 0xb08000, caliper: 0x00ff40, disc: 0x888888, carbon: 0x303a50, lightFront: 0xffffff, lightRear: 0xff8080, interior: 0x8050c0, engine: 0x207060, detail: 0x406040, trim: 0x705030, mirror: 0xe0e0ff, accent: 0xff8000, brake: 0x00a0a0 };
const views: [string, number[], number][] = [['34', [4.6, 1.9, 5.2], 28], ['front', [0, 1, 8], 24], ['rear', [0, 1, -8], 24], ['34r', [-4.6, 2, -5.4], 28], ['left', [9, 0.9, 0], 28], ['right', [-9, 0.9, 0], 28], ['top', [0, 10, 0.01], 28], ['wheel', [3, 0.6, 2.6], 22]];
const cells = mode === 'views' ? views.length : 4;
const cols = mode === 'views' ? 4 : 2, rows = 2;
const car = new VehicleVisual(lib, id); scene.add(car.group);
const lods: LodId[] = ['lod0', 'lod1', 'lod2', 'lod3'];
if (mode === 'views') await car.setLod('lod0');
const rolesOn = q.get('roles') === '1', wire = q.get('wire') === '1';
for (let i = 0; i < cells; i++) {
  if (mode !== 'views') await car.setLod(lods[i]!);
  const v = mode === 'views' ? views[i]! : views[0]!;
  const cam = new THREE.PerspectiveCamera(v[2], W / cols / (H / rows), 0.05, 100);
  cam.position.fromArray(v[1]); cam.lookAt(v[0] === 'wheel' ? new THREE.Vector3(0.9, 0.35, car.manifest.wheels.FL.position[2]) : new THREE.Vector3(0, 0.5, 0));
  if (v[0] === 'wheel') car.setWheels([0, 0, 0, 0], [0.45, 0.45, 0, 0], [0.4, 0.4, 0, 0]);
  car.group.traverse((o) => { if (o instanceof THREE.Mesh) { const m = o.material as THREE.MeshStandardMaterial; if (rolesOn) { const role = (o.userData.role ??= m.userData.role) as string; o.material = new THREE.MeshLambertMaterial({ color: ROLE[role] ?? 0xffffff, side: 2 }); } if (wire) m.wireframe = true; } });
  const x = (i % cols) * (W / cols), y = H - (Math.floor(i / cols) + 1) * (H / rows);
  r.setViewport(x, y, W / cols, H / rows); r.setScissor(x, y, W / cols, H / rows); r.clear(); r.render(scene, cam);
}
document.title = 'ready';
