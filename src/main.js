import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.z = 6;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.3, 0.2, 0.8
));

const ARENA_R = 2.4;
const SPIKE_COUNT = 32;
const INNER_R = ARENA_R - 0.35;

// DAİRE
const ringPts = [];
for (let i = 0; i <= 256; i++) {
  const a = (i / 256) * Math.PI * 2;
  ringPts.push(new THREE.Vector3(Math.cos(a) * ARENA_R, Math.sin(a) * ARENA_R, 0));
}
const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
const ringColors = [];
for (let i = 0; i < ringPts.length; i++) {
  const t = i / ringPts.length;
  ringColors.push(0, 0.6 + t * 0.4, 1.0 - t * 0.5);
}
ringGeo.setAttribute('color', new THREE.Float32BufferAttribute(ringColors, 3));
scene.add(new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ vertexColors: true })));

// DİKENLER
const traps = [];
for (let i = 0; i < SPIKE_COUNT; i++) {
  const t = i / SPIKE_COUNT;
  const a = t * Math.PI * 2;
  const color = new THREE.Color(0, 0.6 + t * 0.4, 1.0 - t * 0.5);

  const ox = Math.cos(a) * ARENA_R;
  const oy = Math.sin(a) * ARENA_R;
  const tipX = Math.cos(a) * (ARENA_R - 0.3);
  const tipY = Math.sin(a) * (ARENA_R - 0.3);
  const perpX = -Math.sin(a) * 0.06;
  const perpY = Math.cos(a) * 0.06;

  const verts = new Float32Array([
    ox + perpX, oy + perpY, 0,
    tipX, tipY, 0,
    ox - perpX, oy - perpY, 0,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);

  traps.push({
    mesh, mat,
    cx: tipX, cy: tipY,
    closed: false,
  });
}

// SES
const ac = new (window.AudioContext || window.webkitAudioContext)();
window.addEventListener('click', () => ac.state === 'suspended' && ac.resume());

function playEat() {
  if (ac.state === 'suspended') ac.resume();
  const g = ac.createGain();
  g.gain.setValueAtTime(0.5, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.3);
  g.connect(ac.destination);
  const o = ac.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(400, ac.currentTime);
  o.frequency.exponentialRampToValueAtTime(80, ac.currentTime + 0.3);
  o.connect(g); o.start(); o.stop(ac.currentTime + 0.3);
}

function playBounce() {
  if (ac.state === 'suspended') ac.resume();
  const g = ac.createGain();
  g.gain.setValueAtTime(0.2, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.15);
  g.connect(ac.destination);
  const o = ac.createOscillator();
  o.type = 'sine'; o.frequency.value = 250;
  o.connect(g); o.start(); o.stop(ac.currentTime + 0.15);
}

// YAZI
const cvs = document.createElement('canvas');
cvs.width = 600; cvs.height = 80;
const c2d = cvs.getContext('2d');
const tex = new THREE.CanvasTexture(cvs);
const label = new THREE.Mesh(
  new THREE.PlaneGeometry(4, 0.55),
  new THREE.MeshBasicMaterial({ map: tex, transparent: true })
);
label.position.set(0, 0, 0.1);
scene.add(label);

function setText(t) {
  c2d.clearRect(0, 0, 600, 80);
  c2d.fillStyle = 'white';
  c2d.font = 'bold 30px Arial';
  c2d.textAlign = 'center';
  c2d.textBaseline = 'middle';
  c2d.fillText(t, 300, 40);
  tex.needsUpdate = true;
}
setText('Can the ball escape the traps?');

// TOPLAR
const BALL_COLORS = [0xff4444, 0xff8800, 0xffff00, 0x44ff88, 0x4488ff, 0xcc44ff];
const balls = [];
let spawnTimer = 0;
let eaten = 0;

function spawnBall() {
  if (eaten >= SPIKE_COUNT) return;
  const color = BALL_COLORS[Math.floor(Math.random() * BALL_COLORS.length)];
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 32, 32),
    new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.8,
      metalness: 0.0, roughness: 0.2,
    })
  );
  mesh.position.set((Math.random() - 0.5) * 2, ARENA_R * 0.7, 0);
  scene.add(mesh);
  balls.push({ mesh, vx: (Math.random() - 0.5) * 0.02, vy: -0.05, alive: true });
}

function update() {
  spawnTimer++;
  if (spawnTimer % 110 === 0) spawnBall();

  for (let i = balls.length - 1; i >= 0; i--) {
    const ball = balls[i];
    if (!ball.alive) continue;

    ball.vy -= 0.001;
    ball.mesh.position.x += ball.vx;
    ball.mesh.position.y += ball.vy;

    const bx = ball.mesh.position.x;
    const by = ball.mesh.position.y;
    const dist = Math.sqrt(bx * bx + by * by);

    // En yakın kapan
    let nearest = null, nd = Infinity;
    traps.forEach(trap => {
      if (trap.closed) return;
      const d = Math.sqrt((bx - trap.cx) ** 2 + (by - trap.cy) ** 2);
      if (d < nd) { nd = d; nearest = trap; }
    });

    // Açık kapana düş
    if (nearest && nd < 0.22) {
      scene.remove(ball.mesh);
      ball.alive = false;
      nearest.closed = true;
      nearest.mat.color.set(0x222222);
      playEat();
      eaten++;
      if (eaten >= SPIKE_COUNT) setText('All traps are full!');
      continue;
    }

    // Kapalı kapana çarp ve sek
    let bounced = false;
    traps.forEach(trap => {
      if (!trap.closed || bounced) return;
      const d = Math.sqrt((bx - trap.cx) ** 2 + (by - trap.cy) ** 2);
      if (d < 0.22) {
        const nx = bx / dist, ny = by / dist;
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.9; ball.vy *= 0.9;
        playBounce();
        bounced = true;
      }
    });

    // Duvara çarp
    if (dist + 0.13 >= INNER_R) {
      const nx = bx / dist, ny = by / dist;
      const dot = ball.vx * nx + ball.vy * ny;
      ball.vx -= 2 * dot * nx;
      ball.vy -= 2 * dot * ny;
      ball.vx *= 0.95; ball.vy *= 0.95;
      ball.mesh.position.x = nx * (INNER_R - 0.14);
      ball.mesh.position.y = ny * (INNER_R - 0.14);
      playBounce();
    }
  }
}

scene.add(new THREE.AmbientLight(0xffffff, 0.1));

function animate() {
  requestAnimationFrame(animate);
  update();
  composer.render();
}

spawnBall();
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});