import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import './style.css';

// ---------- Timer state ----------
const $ = (id) => document.getElementById(id);
const appEvents = new AbortController();
const eventOptions = { signal: appEvents.signal };
let duration = 25 * 60;
let remaining = duration;
let remainingMilliseconds = duration * 1000;
let running = false;
let disposed = false;
let endAt = 0;
let raf = 0;
let animationFrame = 0;
let lastDisplayed = -1;
let audioContext = null;
let progress = 0;
let auraIntensity = 0.7;
let particleIntensity = 0.86;
let completionBurst = 0;
let lastEffectProgress = 0;
let baseCameraDistance = 8.6;
let breathingBone = null;
let rigPositionCalibrated = false;
const rigBasePosition = new THREE.Vector3();
const rigBaseQuaternion = new THREE.Quaternion();
const rigTurnQuaternion = new THREE.Quaternion();
const rigUpAxis = new THREE.Vector3(0, 1, 0);
const breathingBase = new THREE.Quaternion();
const breathingRotation = new THREE.Quaternion();
const breathingAxis = new THREE.Vector3(1, 0, 0);

const format = (seconds) => {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
};
function renderTimer() {
  $('timer').textContent = format(remaining);
  $('minutes').textContent = Math.round(duration / 60);
  const elapsed = duration - remaining;
  $('elapsedLabel').textContent = `${format(elapsed)} ELAPSED`;
  $('remainingLabel').textContent = `${format(remaining)} REMAINING`;
  $('progress').style.width = `${Math.min(100, elapsed / duration * 100)}%`;
}
function setStatus(text) { $('statusLabel').textContent = text; }
function setHint(text) { $('hint').textContent = text; }
function triggerCompletionFlash() {
  const flash = $('completionFlash');
  flash.classList.remove('active');
  void flash.offsetWidth;
  flash.classList.add('active');
}
function setDurationControlsDisabled(disabled) {
  $('minusBtn').disabled = disabled;
  $('plusBtn').disabled = disabled;
  document.querySelectorAll('.preset').forEach(button => { button.disabled = disabled; });
}
function setDuration(minutes) {
  if (running) return;
  duration = Math.max(1, Math.min(180, minutes)) * 60;
  remaining = duration;
  remainingMilliseconds = duration * 1000;
  document.querySelectorAll('.preset').forEach(b => b.classList.toggle('active', Number(b.dataset.min) === duration / 60));
  $('completion').classList.add('hidden');
  $('completionFlash').classList.remove('active');
  setStatus('SYSTEM READY');
  $('startBtn').innerHTML = '<span>▶</span> BEGIN ASCENSION';
  setHint('Choose your duration. When the timer starts, the warrior begins to descend.');
  renderTimer();
}
function completeSession() {
  running = false;
  remaining = 0;
  remainingMilliseconds = 0;
  setDurationControlsDisabled(false);
  cancelAnimationFrame(raf);
  setStatus('SESSION COMPLETE');
  $('poseLabel').textContent = 'STANDING';
  $('startBtn').innerHTML = '<span>▶</span> BEGIN AGAIN';
  $('completion').classList.remove('hidden');
  triggerCompletionFlash();
  playCompletionSound();
}
function tick() {
  if (!running) return;
  remainingMilliseconds = Math.max(0, endAt - performance.now());
  remaining = Math.ceil(remainingMilliseconds / 1000);
  if (remaining !== lastDisplayed) {
    lastDisplayed = remaining;
    renderTimer();
  }
  if (remainingMilliseconds <= 0) {
    completeSession();
    return;
  }
  raf = requestAnimationFrame(tick);
}
function startPause() {
  if (!running) {
    if (remainingMilliseconds <= 0) { setDuration(duration / 60); }
    running = true;
    setDurationControlsDisabled(true);
    endAt = performance.now() + remainingMilliseconds;
    lastDisplayed = -1;
    setStatus('FOCUS IN PROGRESS');
    $('startBtn').innerHTML = '<span>Ⅱ</span> PAUSE SESSION';
    setHint('Stay with it. The warrior moves with your progress.');
    // Audio must be unlocked by a user gesture in modern browsers.
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    audioContext.resume?.();
    tick();
  } else {
    remainingMilliseconds = Math.max(0, endAt - performance.now());
    remaining = Math.ceil(remainingMilliseconds / 1000);
    running = false;
    if (remainingMilliseconds <= 0) {
      remaining = 0;
      lastDisplayed = 0;
      renderTimer();
      completeSession();
      return;
    }
    setDurationControlsDisabled(false);
    cancelAnimationFrame(raf);
    setStatus('SESSION PAUSED');
    $('startBtn').innerHTML = '<span>▶</span> RESUME SESSION';
    setHint('Paused. Your progress is محفوظ — resume when ready.');
    renderTimer();
  }
}
function reset() {
  running = false;
  setDurationControlsDisabled(false);
  cancelAnimationFrame(raf);
  remaining = duration;
  remainingMilliseconds = duration * 1000;
  $('completion').classList.add('hidden');
  $('completionFlash').classList.remove('active');
  $('startBtn').innerHTML = '<span>▶</span> BEGIN ASCENSION';
  setStatus('SYSTEM READY');
  setHint('Choose your duration. When the timer starts, the warrior begins to descend.');
  renderTimer();
}
$('startBtn').addEventListener('click', startPause, eventOptions);
$('resetBtn').addEventListener('click', reset, eventOptions);
$('againBtn').addEventListener('click', () => { reset(); startPause(); }, eventOptions);
$('minusBtn').addEventListener('click', () => setDuration(duration / 60 - 5), eventOptions);
$('plusBtn').addEventListener('click', () => setDuration(duration / 60 + 5), eventOptions);
document.querySelectorAll('.preset').forEach(button => {
  button.addEventListener('click', () => setDuration(Number(button.dataset.min)), eventOptions);
});
window.addEventListener('keydown', (event) => {
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) startPause();
  } else if (event.key.toLowerCase() === 'r') {
    event.preventDefault();
    reset();
  }
}, eventOptions);

// ---------- Original Web Audio completion sting ----------
function playCompletionSound() {
  try {
    const ctx = audioContext || new (window.AudioContext || window.webkitAudioContext)();
    audioContext = ctx;
    ctx.resume();
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.28, now + 0.08);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
    master.connect(ctx.destination);

    // Original cinematic impact: low boom + rising metallic harmonic chord.
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(92, now);
    boom.frequency.exponentialRampToValueAtTime(38, now + 0.75);
    boomGain.gain.setValueAtTime(0.8, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    boom.connect(boomGain).connect(master);
    boom.start(now); boom.stop(now + 1.15);

    [110, 164.81, 220, 329.63, 440].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq * 0.72, now + 0.12);
      osc.frequency.exponentialRampToValueAtTime(freq, now + 1.15 + i * 0.05);
      gain.gain.setValueAtTime(0.0001, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.16 / (i + 1), now + 0.38);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
      osc.connect(gain).connect(master);
      osc.start(now + 0.12); osc.stop(now + 2.9);
    });
  } catch (e) { console.warn('Audio playback unavailable:', e); }
}

// ---------- Three.js character scene ----------
const mount = $('scene');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b0910, 0.055);
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
camera.position.set(0, 2.0, 8.6);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.style.position = 'fixed';
renderer.domElement.style.inset = '0';
renderer.domElement.style.width = '100vw';
renderer.domElement.style.height = '100vh';
renderer.domElement.style.zIndex = '0';
renderer.domElement.style.pointerEvents = 'none';
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xb9bdca, 0x100b12, 1.65));
const key = new THREE.DirectionalLight(0xffe8dd, 6.0);
key.position.set(0, 4.5, 5);
key.target.position.set(0, 1.6, 0);
key.castShadow = true;
key.shadow.mapSize.set(512, 512);
key.shadow.radius = 4;
scene.add(key);
scene.add(key.target);
const frontFill = new THREE.PointLight(0xfff7f0, 3.0, 12);
frontFill.position.set(0, 3.5, 4.5);
scene.add(frontFill);
const fill = new THREE.DirectionalLight(0xd5e1f2, 1.6);
fill.position.set(-4, 2.5, 3);
scene.add(fill);
const rim = new THREE.PointLight(0xe1244e, 23, 15);
rim.position.set(-3, 3, -2);
scene.add(rim);
const sideRim = new THREE.PointLight(0x9d1837, 10, 12);
sideRim.position.set(3, 2.4, -1.2);
scene.add(sideRim);

const mat = (color, metalness=0.2, roughness=0.55) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
const dark = mat(0x171923, 0.55, 0.35);
const armor = mat(0x292a36, 0.7, 0.3);
const red = mat(0x9d1739, 0.35, 0.38);
const skin = mat(0xb58b83, 0.05, 0.7);
const gold = mat(0x9b7846, 0.7, 0.28);
const cloth = mat(0x090b12, 0.05, 0.95);

function capsule(parent, material, radius, length, position, scale=[1,1,1]) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 5, 10), material);
  mesh.position.set(...position); mesh.scale.set(...scale); parent.add(mesh); return mesh;
}
function sphere(parent, material, scale, position) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), material);
  mesh.scale.set(...scale); mesh.position.set(...position); parent.add(mesh); return mesh;
}
function link(parent, material, a, b, radius) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const d = new THREE.Vector3().subVectors(end, start);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius*0.92, d.length(), 12), material);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), d.normalize());
  parent.add(mesh); return mesh;
}
const root = new THREE.Group(); scene.add(root);
// Procedural fallback remains visible until the external rigged FBX loads.
let samuraiModel = null;
let samuraiMixer = null;
let rigBones = {};
let rigRestPose = new Map();
let rigBaseScale = 1;
const pelvis = new THREE.Group(); pelvis.position.y = 1.55; root.add(pelvis);
const torso = new THREE.Group(); torso.position.y = 0.53; pelvis.add(torso);
capsule(torso, dark, .34, .62, [0, .15, 0], [1.05,1.05,.72]);
sphere(torso, armor, [.48,.28,.34], [0,.49,0]);
sphere(torso, red, [.43,.12,.35], [0,.22,.015]);
capsule(torso, cloth, .22, .48, [0,-.37,0], [1.2,.7,.8]);
// chest plates
for (const side of [-1,1]) {
  const p = sphere(torso, armor, [.28,.22,.12], [side*.28,.31,.19]); p.rotation.z = side*-.18;
  sphere(torso, gold, [.035,.17,.035], [side*.29,.31,.31]);
}
// neck and head
capsule(torso, skin, .105, .12, [0,.67,0]);
const head = new THREE.Group(); head.position.set(0,.91,0); torso.add(head);
sphere(head, skin, [.22,.29,.2], [0,0,0]);
sphere(head, dark, [.235,.16,.215], [0,.18,-.015]); // hair cap
for(let i=0;i<5;i++){const strand=sphere(head,dark,[.055,.19,.07],[-.16+i*.08,.23,.11]);strand.rotation.z=-.35+i*.12;}
const mask = sphere(head, dark, [.19,.095,.035], [0,-.035,.18]);
sphere(head, red, [.035,.018,.012], [-.075,.005,.215]); sphere(head, red, [.035,.018,.012], [.075,.005,.215]);
// shoulder armor and arms
const arms=[];
for (const side of [-1,1]) {
  const shoulder = new THREE.Group(); shoulder.position.set(side*.48,.48,0); torso.add(shoulder);
  sphere(shoulder, armor, [.22,.2,.22], [0,0,0]);
  capsule(shoulder, dark, .105, .37, [side*.02,-.27,0], [1,1,.95]);
  const elbow = new THREE.Group(); elbow.position.set(side*.02,-.48,0); shoulder.add(elbow);
  sphere(elbow, gold, [.12,.11,.12], [0,0,0]);
  capsule(elbow, armor, .09, .31, [0,-.22,.015]);
  const hand = sphere(elbow, skin, [.105,.12,.09], [0,-.45,.02]);
  arms.push({shoulder, elbow, side});
}
// waist sash
const sash = new THREE.Mesh(new THREE.BoxGeometry(.85,.13,.42), red); sash.position.set(0,-.16,0); pelvis.add(sash);
const sashTail = new THREE.Mesh(new THREE.BoxGeometry(.18,.78,.06), red); sashTail.position.set(.32,-.58,-.08); sashTail.rotation.z=-.22; pelvis.add(sashTail);

// legs are independently hinged from pelvis; groups allow standing -> kneeling.
const legs=[];
for (const side of [-1,1]) {
  const hip = new THREE.Group(); hip.position.set(side*.22,-.05,0); pelvis.add(hip);
  capsule(hip, dark, .16, .52, [0,-.43,0], [1,1,.95]);
  sphere(hip, armor, [.18,.18,.2], [0,-.16,.02]);
  const knee = new THREE.Group(); knee.position.set(0,-.78,.015); hip.add(knee);
  sphere(knee, armor, [.17,.15,.17], [0,0,0]);
  capsule(knee, dark, .13, .48, [0,-.35,0]);
  const foot = new THREE.Group(); foot.position.set(0,-.68,.08); knee.add(foot);
  const boot = new THREE.Mesh(new THREE.BoxGeometry(.28,.14,.48), armor); boot.position.set(0,-.02,.13); foot.add(boot);
  legs.push({hip,knee,foot,side});
}

// Ground ring + floating ember motes.
const ringMat = new THREE.MeshBasicMaterial({color:0x9f2449,transparent:true,opacity:.45});
const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2,.012,8,80), ringMat); ring.rotation.x=Math.PI/2; ring.position.y=.03; root.add(ring);
const floor = new THREE.Mesh(new THREE.CircleGeometry(2.5,64), new THREE.MeshBasicMaterial({color:0x130d16,transparent:true,opacity:.7}));
floor.rotation.x=-Math.PI/2; floor.position.y=-.02; floor.receiveShadow = true; scene.add(floor);

const auraMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uIntensity: { value: 0.7 },
    uMouseUv: { value: new THREE.Vector2(-1, -1) },
    uRippleAge: { value: 2 },
    uAspect: { value: 1 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform float uIntensity;
    uniform vec2 uMouseUv;
    uniform float uRippleAge;
    uniform float uAspect;
    varying vec2 vUv;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    float fbm(vec2 p) {
      float value = 0.0;
      float amplitude = 0.5;
      for (int i = 0; i < 4; i++) {
        value += amplitude * noise(p);
        p = p * 2.03 + vec2(17.1, 9.2);
        amplitude *= 0.5;
      }
      return value;
    }
    void main() {
      vec2 q = vUv;
      q.x += sin(q.y * 8.0 + uTime * 0.12) * 0.025;
      q.y -= uTime * 0.012;
      float cloud = fbm(q * vec2(3.2, 2.1));
      float radius = length((vUv - vec2(0.5, 0.47)) * vec2(1.0, 1.3));
      float mask = 1.0 - smoothstep(0.2, 0.72, radius);
      float smoke = smoothstep(0.38, 0.76, cloud) * mask;
      float warp = fbm(q * vec2(8.0, 3.5) + vec2(0.0, uTime * 0.025));
      float strands = pow(max(0.0, sin((q.x + (warp - 0.5) * 0.11) * 37.0 + uTime * 0.1)), 9.0);
      float wisps = strands * smoothstep(0.38, 0.8, cloud) * mask;
      vec3 color = mix(vec3(0.045, 0.003, 0.012), vec3(0.22, 0.012, 0.035), smoothstep(0.3, 0.8, cloud));
      float mouseDistance = length((vUv - uMouseUv) * vec2(uAspect, 1.0));
      float ripple = exp(-abs(mouseDistance - uRippleAge * 0.14) * 180.0) * exp(-uRippleAge * 3.0);
      float alpha = (smoke * 0.18 + wisps * 0.035 + ripple * 0.075) * uIntensity;
      gl_FragColor = vec4(color, alpha);
    }
  `,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  toneMapped: false
});
const auraGeometry = new THREE.PlaneGeometry(5.4, 4.8);
const aura = new THREE.Mesh(auraGeometry, auraMaterial);
aura.position.set(0, 1.85, -1.7);
scene.add(aura);

const particleCount = 440;
const particleGeometry = new THREE.BufferGeometry();
const particlePositions = new Float32Array(particleCount * 3);
const particleColors = new Float32Array(particleCount * 3);
const particleSizes = new Float32Array(particleCount);
const particleOpacities = new Float32Array(particleCount);
const particleRotations = new Float32Array(particleCount);
const particleData = [];
const dustColor = new THREE.Color(0xa2747e);
const emberColor = new THREE.Color(0xff394b);
const sparkColor = new THREE.Color(0xff9670);

for (let i = 0; i < particleCount; i++) {
  const type = i < 288 ? 'dust' : i < 420 ? 'ember' : 'spark';
  const color = type === 'dust' ? dustColor : type === 'ember' ? emberColor : sparkColor;
  const offset = i * 3;
  const angle = Math.random() * Math.PI * 2;
  const speed = type === 'dust' ? 0.018 + Math.random() * 0.05 : type === 'ember' ? 0.025 + Math.random() * 0.085 : 0.04 + Math.random() * 0.12;
  particleColors[offset] = color.r;
  particleColors[offset + 1] = color.g;
  particleColors[offset + 2] = color.b;
  particleSizes[i] = type === 'dust' ? 1.4 + Math.random() * 1.4 : type === 'ember' ? 2.4 + Math.random() * 2.4 : 3.5 + Math.random() * 2.5;
  particleOpacities[i] = type === 'dust' ? 0.07 + Math.random() * 0.08 : type === 'ember' ? 0.18 + Math.random() * 0.18 : 0.4 + Math.random() * 0.25;
  particleRotations[i] = Math.random() * Math.PI * 2;
  particleData.push({
    type,
    screenX: Math.random() * 2.16 - 1.08,
    screenY: Math.random() * 2.16 - 1.08,
    depth: -1.45 - Math.random() * 2.1,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed + (type === 'ember' ? 0.012 : 0),
    rotationSpeed: (Math.random() - 0.5) * (type === 'spark' ? 1.2 : 0.5),
    aspect: type === 'spark' ? 0.28 + Math.random() * 0.18 : 1,
    glow: type === 'spark' || (type === 'ember' && i % 4 === 0) ? 1 : 0,
    drag: 0.08 + Math.random() * 0.12,
    wind: 0.012 + Math.random() * 0.03,
    lift: type === 'ember' ? 0.002 + Math.random() * 0.008 : Math.random() * 0.002,
    phase: Math.random() * Math.PI * 2,
    flicker: 1.2 + Math.random() * 5,
    baseOpacity: particleOpacities[i],
    persistent: i % 6 === 0
  });
}
function projectParticlePositions() {
  const halfFovTangent = Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5);
  for (let i = 0; i < particleCount; i++) {
    const data = particleData[i];
    const offset = i * 3;
    const halfHeight = halfFovTangent * (camera.position.z - data.depth);
    particlePositions[offset] = data.screenX * halfHeight * camera.aspect;
    particlePositions[offset + 1] = camera.position.y + data.screenY * halfHeight;
    particlePositions[offset + 2] = data.depth;
  }
}
particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3).setUsage(THREE.DynamicDrawUsage));
particleGeometry.setAttribute('aColor', new THREE.BufferAttribute(particleColors, 3));
particleGeometry.setAttribute('aSize', new THREE.BufferAttribute(particleSizes, 1));
particleGeometry.setAttribute('aOpacity', new THREE.BufferAttribute(particleOpacities, 1).setUsage(THREE.DynamicDrawUsage));
particleGeometry.setAttribute('aRotation', new THREE.BufferAttribute(particleRotations, 1).setUsage(THREE.DynamicDrawUsage));
particleGeometry.setAttribute('aAspect', new THREE.BufferAttribute(new Float32Array(particleData.map((data) => data.aspect)), 1));
particleGeometry.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(particleData.map((data) => data.glow)), 1));
const particleMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    uIntensity: { value: 0.72 }
  },
  vertexShader: `
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aOpacity;
    attribute float aRotation;
    attribute float aAspect;
    attribute float aGlow;
    uniform float uPixelRatio;
    varying vec3 vColor;
    varying float vOpacity;
    varying float vRotation;
    varying float vAspect;
    varying float vGlow;
    void main() {
      vColor = aColor;
      vOpacity = aOpacity;
      vRotation = aRotation;
      vAspect = aAspect;
      vGlow = aGlow;
      vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * viewPosition;
      gl_PointSize = aSize * uPixelRatio * (14.0 / max(1.0, -viewPosition.z));
    }
  `,
  fragmentShader: `
    uniform float uIntensity;
    varying vec3 vColor;
    varying float vOpacity;
    varying float vRotation;
    varying float vAspect;
    varying float vGlow;
    void main() {
      vec2 point = gl_PointCoord - vec2(0.5);
      float c = cos(vRotation);
      float s = sin(vRotation);
      point = mat2(c, -s, s, c) * point;
      point.x *= vAspect;
      float radius = length(point);
      float core = 1.0 - smoothstep(0.08, 0.48, radius);
      float glow = exp(-radius * radius * 20.0) * vGlow * 0.28;
      float alpha = (core * 0.68 + glow) * vOpacity * uIntensity;
      gl_FragColor = vec4(vColor, alpha);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false
});
const particles = new THREE.Points(particleGeometry, particleMaterial);
particles.frustumCulled = false;
scene.add(particles);

const pointerNdc = new THREE.Vector2();
const previousPointerNdc = new THREE.Vector2();
const pointerVelocity = new THREE.Vector2();
const pointerUv = new THREE.Vector2(-1, -1);
let pointerHasMoved = false;
let pointerLastTime = 0;
let pointerRippleAge = 2;
let pointerInfluence = 0;

function smooth(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);}
function findRigBone(rootObject, candidates) {
  const wanted = candidates.map(name => name.toLowerCase());
  let found = null;
  rootObject.traverse(node => {
    if (found || !node.isBone) return;
    const name = node.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (wanted.some(candidate => name === candidate.replace(/[^a-z0-9]/g, '').toLowerCase())) found = node;
  });
  return found;
}

let kneelAction = null;
let kneelClipDuration = 0;

function alignSamuraiToPlatform() {
  samuraiModel.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3().setFromObject(samuraiModel, true);
  const center = bounds.getCenter(new THREE.Vector3());
  samuraiModel.position.x -= center.x;
  samuraiModel.position.y += floor.position.y - bounds.min.y;
  samuraiModel.position.z -= center.z;
}

function disposeModelResources(model) {
  if (!model) return;
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  model.traverse((node) => {
    if (node.geometry) geometries.add(node.geometry);
    if (node.material) {
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        materials.add(material);
      }
    }
  });
  materials.forEach((material) => {
    Object.values(material).forEach((value) => {
      if (value && value.isTexture) textures.add(value);
    });
  });

  textures.forEach((texture) => texture.dispose());
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  model.parent?.remove(model);
}

function loadRiggedGoku() {
  const loader = new FBXLoader();
  loader.load('/models/new-character.fbx', (fbx) => {
    if (disposed) {
      disposeModelResources(fbx);
      return;
    }
    if (samuraiMixer && samuraiModel) {
      samuraiMixer.stopAllAction();
      samuraiMixer.uncacheRoot(samuraiModel);
    }
    samuraiMixer = null;
    kneelAction = null;
    kneelClipDuration = 0;
    breathingBone = null;
    rigPositionCalibrated = false;
    disposeModelResources(samuraiModel);
    samuraiModel = fbx;

    // Normalize the imported FBX size, then align it after sampling the initial clip pose.
    samuraiModel.updateWorldMatrix(true, true);
    const bounds = new THREE.Box3().setFromObject(samuraiModel);
    const size = new THREE.Vector3();
    bounds.getSize(size);
    rigBaseScale = 3.5 / Math.max(size.y, 0.001);
    samuraiModel.scale.setScalar(rigBaseScale);

    samuraiModel.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
        if (node.material) {
          const materials = Array.isArray(node.material) ? node.material : [node.material];
          materials.forEach((material) => {
            material.side = THREE.DoubleSide;
            material.needsUpdate = true;
          });
        }
      }
    });

    scene.add(samuraiModel);
    breathingBone = findRigBone(samuraiModel, [
      'mixamorigSpine2',
      'Spine2',
      'UpperChest',
      'Chest'
    ]);
    if (breathingBone) breathingBase.copy(breathingBone.quaternion);

    const clip = fbx.animations.find((item) => /kneel/i.test(item.name) && item.duration > 0 && item.tracks.length)
      || fbx.animations.find((item) => item.duration > 0 && item.tracks.length);
    if (clip) {
      samuraiMixer = new THREE.AnimationMixer(samuraiModel);
      kneelClipDuration = clip.duration;
      kneelAction = samuraiMixer.clipAction(clip);
      kneelAction.reset();
      kneelAction.setLoop(THREE.LoopOnce, 1);
      kneelAction.clampWhenFinished = true;
      kneelAction.play();
      kneelAction.paused = true;
      console.info(
        `BANKAI: character FBX loaded; using "${clip.name}" (${clip.duration.toFixed(2)}s). Available clips:`,
        fbx.animations.map((item) => ({ name: item.name, duration: item.duration }))
      );
    } else {
      console.warn('BANKAI: character FBX loaded, but no usable embedded animation clip was found.');
      setHint('Character loaded, but this FBX has no usable embedded animation.');
    }

    root.visible = false;
    updatePose(progress);
    alignSamuraiToPlatform();
    rigBasePosition.copy(samuraiModel.position);
    rigBaseQuaternion.copy(samuraiModel.quaternion);
    rigPositionCalibrated = true;
    setHint('Character is ready. Start the session to begin the animation.');
  }, undefined, (error) => {
    console.error('BANKAI: failed to load /models/new-character.fbx', error);
    setHint('Could not load the character FBX. Check public/models/new-character.fbx and the browser console.');
  });
}

function updatePose(p) {
  progress = Math.max(0, Math.min(1, p));
  const bend = smooth(.02, .98, progress);
  const poseLabel = progress < .03 ? 'FALLEN' : progress < .98 ? 'RISING' : 'STANDING';
  if ($('poseLabel').textContent !== poseLabel) $('poseLabel').textContent = poseLabel;

  // Keep the original procedural samurai as a fallback while the FBX loads.
  pelvis.position.y = 1.55 - .72*bend;
  pelvis.rotation.x = .08*bend;
  torso.rotation.x = .04 + .48*bend;
  head.rotation.x = -.08*bend;
  legs[0].hip.rotation.x = -.10 + 1.48*bend;
  legs[0].knee.rotation.x = .12 + .22*bend;
  legs[0].foot.rotation.x = -.1*bend;
  legs[1].hip.rotation.x = .08 + .72*bend;
  legs[1].knee.rotation.x = .08 + 1.38*bend;
  legs[1].foot.rotation.x = -.08 - .85*bend;
  for (const {shoulder, elbow, side} of arms) {
    shoulder.rotation.z = side * (.08 + .13*bend);
    shoulder.rotation.x = .08 + .28*bend;
    elbow.rotation.x = -.15 - .42*bend;
  }

  if (samuraiModel) {
    // The imported Mixamo clip is scrubbed forward by normalized Pomodoro progress.
    // Pausing the action prevents wall-clock playback; assigning action.time
    // makes the pose deterministic when the timer pauses, resumes, or resets.
    if (breathingBone) breathingBone.quaternion.copy(breathingBase);
    if (kneelAction && kneelClipDuration > 0 && samuraiMixer) {
      kneelAction.paused = true;
      kneelAction.time = progress * kneelClipDuration;
      samuraiMixer.update(0);
    }
    if (rigPositionCalibrated) {
      samuraiModel.position.copy(rigBasePosition);
      const turnProgress = smooth(.72, .99, progress);
      rigTurnQuaternion.setFromAxisAngle(rigUpAxis, THREE.MathUtils.degToRad(30 * turnProgress));
      samuraiModel.quaternion.copy(rigBaseQuaternion).multiply(rigTurnQuaternion);
    }
    if (breathingBone) breathingBase.copy(breathingBone.quaternion);
  }

  ring.scale.setScalar(1 + bend*.32);
  ring.material.opacity = .25 + bend*.45;
}
updatePose(0);
renderTimer();
loadRiggedGoku();

function resize() {
  const mountWidth = mount.clientWidth || 400;
  const mountHeight = mount.clientHeight || 500;
  const viewportWidth = window.innerWidth || 1;
  const viewportHeight = window.innerHeight || 1;
  const baseFov = THREE.MathUtils.degToRad(34);
  const bounds = mount.getBoundingClientRect();
  baseCameraDistance = mountWidth < 500 ? 9.5 : 8.6;
  camera.aspect = viewportWidth / viewportHeight;
  camera.fov = THREE.MathUtils.radToDeg(
    2 * Math.atan(Math.tan(baseFov / 2) * viewportHeight / mountHeight)
  );
  camera.position.x = 0;
  camera.position.z = baseCameraDistance - cameraZoom(progress);
  const pixelsPerWorldUnit = mountHeight / (2 * Math.tan(baseFov / 2) * baseCameraDistance);
  camera.position.y = 1.8 + (bounds.top + bounds.height / 2 - viewportHeight / 2) / pixelsPerWorldUnit;
  camera.updateProjectionMatrix();
  renderer.setSize(viewportWidth, viewportHeight, false);

  const auraHalfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * (camera.position.z - aura.position.z);
  aura.position.set(0, camera.position.y, -1.7);
  aura.scale.set((2 * auraHalfHeight * camera.aspect) / 5.4, (2 * auraHalfHeight) / 4.8, 1);
  auraMaterial.uniforms.uAspect.value = camera.aspect;
  projectParticlePositions();
  particleGeometry.attributes.position.needsUpdate = true;
}
window.addEventListener('resize', resize, eventOptions); resize();
const clock = new THREE.Clock();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) clock.getDelta();
}, eventOptions);

function trackPointer(event) {
  pointerNdc.set(
    (event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1,
    -(event.clientY / Math.max(window.innerHeight, 1)) * 2 + 1
  );
  const now = performance.now();
  if (pointerHasMoved) {
    const elapsed = THREE.MathUtils.clamp((now - pointerLastTime) / 1000, 0.008, 0.08);
    pointerVelocity.set(
      (pointerNdc.x - previousPointerNdc.x) / elapsed,
      (pointerNdc.y - previousPointerNdc.y) / elapsed
    ).clampLength(0, 2.4);
  } else {
    pointerHasMoved = true;
    pointerVelocity.set(0, 0);
  }
  pointerLastTime = now;
  previousPointerNdc.copy(pointerNdc);
  pointerUv.set(pointerNdc.x * 0.5 + 0.5, pointerNdc.y * 0.5 + 0.5);
  pointerRippleAge = 0;
  pointerInfluence = 1;
}

window.addEventListener('pointermove', trackPointer, eventOptions);
window.addEventListener('pointerout', (event) => {
  if (event.relatedTarget) return;
  pointerHasMoved = false;
}, eventOptions);
window.addEventListener('blur', () => {
  pointerHasMoved = false;
}, eventOptions);

function cameraZoom(p) {
  return 0.55 * smooth(.75, .95, p) + 0.35 * smooth(.95, 1, p);
}
function timerProgress() {
  const timeLeft = running ? Math.max(0, endAt - performance.now()) : remainingMilliseconds;
  return THREE.MathUtils.clamp(1 - timeLeft / (duration * 1000), 0, 1);
}
function animate() {
  if (disposed) return;
  animationFrame = requestAnimationFrame(animate);
  if (document.hidden) return;
  const delta = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  updatePose(timerProgress());
  auraMaterial.uniforms.uTime.value = t;
  pointerRippleAge = Math.min(pointerRippleAge + delta, 2);
  auraMaterial.uniforms.uMouseUv.value.copy(pointerUv);
  auraMaterial.uniforms.uRippleAge.value = pointerRippleAge;
  const middleProgress = smooth(.22, .62, progress);
  const nearFinish = smooth(.72, .96, progress);
  const targetAuraIntensity = .38 + middleProgress * 0.2 + nearFinish * 0.32 + completionBurst * 0.2;
  auraIntensity = THREE.MathUtils.damp(auraIntensity, targetAuraIntensity, 5, delta);
  auraMaterial.uniforms.uIntensity.value = auraIntensity;
  const targetParticleIntensity = .86 + middleProgress * 0.12 + nearFinish * 0.16 + completionBurst * 0.32;
  particleIntensity = THREE.MathUtils.damp(particleIntensity, targetParticleIntensity, 5, delta);
  particleMaterial.uniforms.uIntensity.value = particleIntensity;
  pointerInfluence *= Math.exp(-3.2 * delta);
  pointerVelocity.multiplyScalar(Math.exp(-4.5 * delta));
  const targetCameraDistance = baseCameraDistance - cameraZoom(progress);
  camera.position.z += (targetCameraDistance - camera.position.z) * (1 - Math.exp(-delta * 4));
  if (breathingBone) {
    const breath = Math.sin(t * 1.35) * .012 * (running ? .25 : 1);
    breathingRotation.setFromAxisAngle(breathingAxis, breath);
    breathingBone.quaternion.copy(breathingBase).multiply(breathingRotation);
  }
  // Animation pose is scrubbed directly from timer progress in updatePose().
  root.position.y = Math.sin(t*1.2)*.025;
  root.rotation.y = Math.sin(t*.35)*.045;
  if (progress < lastEffectProgress - 0.2) completionBurst = 0;
  if (progress >= 0.999 && lastEffectProgress < 0.999) {
    completionBurst = 1;
    for (const data of particleData) {
      if (data.type === 'dust') continue;
      const length = Math.max(Math.hypot(data.screenX, data.screenY), 0.12);
      const impulse = data.type === 'spark' ? 1.15 : 0.62;
      data.vx += data.screenX / length * impulse;
      data.vy += data.screenY / length * impulse;
    }
  }
  lastEffectProgress = progress;
  completionBurst = Math.max(0, completionBurst - delta * 1.15);
  for (let i = 0; i < particleCount; i++) {
    const data = particleData[i];
    data.vx += Math.sin(t * 0.31 + data.phase) * data.wind * delta;
    data.vy += (Math.cos(t * 0.23 + data.phase * 1.7) * data.wind + data.lift) * delta;

    const dx = data.screenX - pointerNdc.x;
    const dy = data.screenY - pointerNdc.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const interactionRadius = 0.32;
    if (pointerInfluence > 0 && distance < interactionRadius) {
      const falloff = 1 - distance / interactionRadius;
      const influence = falloff * falloff * pointerInfluence / (distance + 0.08);
      data.vx += (dx * 1.4 * influence + pointerVelocity.x * falloff * 0.08) * delta;
      data.vy += (dy * 1.4 * influence + pointerVelocity.y * falloff * 0.08) * delta;
    }
    if (data.type !== 'dust' && nearFinish > 0) {
      data.vx -= data.screenX * nearFinish * 0.035 * delta;
      data.vy -= data.screenY * nearFinish * 0.035 * delta;
    }

    const drag = Math.exp(-data.drag * delta);
    data.vx *= drag;
    data.vy *= drag;
    const speed = Math.hypot(data.vx, data.vy);
    if (speed > 0.28) {
      data.vx *= 0.28 / speed;
      data.vy *= 0.28 / speed;
    }
    data.screenX += data.vx * delta;
    data.screenY += data.vy * delta;
    particleRotations[i] += data.rotationSpeed * delta;

    if (data.screenX < -1.08) data.screenX = 1.08;
    else if (data.screenX > 1.08) data.screenX = -1.08;
    if (data.screenY < -1.08) data.screenY = 1.08;
    else if (data.screenY > 1.08) data.screenY = -1.08;

    const edgeFade = THREE.MathUtils.clamp((1.08 - Math.max(Math.abs(data.screenX), Math.abs(data.screenY))) / 0.08, 0, 1);
    const fade = data.persistent ? 0.82 : 0.68 + middleProgress * 0.15 + nearFinish * 0.2;
    const flicker = 0.76 + 0.24 * (0.5 + 0.5 * Math.sin(t * data.flicker + data.phase));
    particleOpacities[i] = data.baseOpacity * fade * flicker * edgeFade * (1 + completionBurst * 0.75);
  }
  projectParticlePositions();
  particleGeometry.attributes.position.needsUpdate = true;
  particleGeometry.attributes.aOpacity.needsUpdate = true;
  particleGeometry.attributes.aRotation.needsUpdate = true;
  renderer.render(scene,camera);
}
animate();

function dispose() {
  if (disposed) return;
  disposed = true;
  cancelAnimationFrame(animationFrame);
  cancelAnimationFrame(raf);
  appEvents.abort();
  if (samuraiMixer && samuraiModel) {
    samuraiMixer.stopAllAction();
    samuraiMixer.uncacheRoot(samuraiModel);
  }
  samuraiMixer = null;
  kneelAction = null;
  disposeModelResources(samuraiModel);
  samuraiModel = null;
  auraGeometry.dispose();
  auraMaterial.dispose();
  particleGeometry.dispose();
  particleMaterial.dispose();
  renderer.dispose();
  if (audioContext && audioContext.state !== 'closed') {
    audioContext.close().catch(error => console.warn('Audio context cleanup failed:', error));
  }
}
window.addEventListener('pagehide', dispose, { once: true });
