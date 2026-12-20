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
let auraIntensity = 0.1;
let particleIntensity = 0.12;
let baseCameraDistance = 8.6;
let breathingBone = null;
let rigPositionCalibrated = false;
const rigBasePosition = new THREE.Vector3();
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
  $('poseLabel').textContent = 'KNEELING';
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
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x9e9bb9, 0x160b13, 2.1));
const key = new THREE.DirectionalLight(0xffdce4, 3.1); key.position.set(3, 6, 5); scene.add(key);
const rim = new THREE.PointLight(0xe52b59, 28, 12); rim.position.set(-3, 2.8, -1); scene.add(rim);
const fill = new THREE.PointLight(0x5a56b9, 12, 10); fill.position.set(3, 1, 1); scene.add(fill);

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
// Procedural fallback remains visible until the external rigged GLB loads.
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
floor.rotation.x=-Math.PI/2; floor.position.y=-.02; scene.add(floor);

const auraMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uIntensity: { value: 0.12 }
  },
  vertexShader: `
    uniform float uTime;
    uniform float uIntensity;
    varying vec3 vNormal;
    varying vec3 vViewPosition;
    void main() {
      float ripple = sin(position.y * 10.0 + uTime * 2.2) + sin(position.x * 8.0 - uTime * 1.7);
      vec3 displaced = position + normal * ripple * 0.012 * uIntensity;
      vec4 viewPosition = modelViewMatrix * vec4(displaced, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vViewPosition = -viewPosition.xyz;
      gl_Position = projectionMatrix * viewPosition;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform float uIntensity;
    varying vec3 vNormal;
    varying vec3 vViewPosition;
    void main() {
      float facing = max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0);
      float rim = pow(1.0 - facing, 2.1);
      float pulse = 0.78 + 0.22 * sin(uTime * 3.0);
      float alpha = (0.035 + rim * 0.34) * uIntensity * pulse;
      gl_FragColor = vec4(1.0, 0.018, 0.075, alpha);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.BackSide,
  toneMapped: false
});
const aura = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), auraMaterial);
aura.position.y = 1.75;
aura.scale.set(1.25, 2.0, 0.9);
scene.add(aura);

const particles = new THREE.Group(); scene.add(particles);
const particleGeometry = new THREE.SphereGeometry(1, 6, 6);
const particleMaterials = [
  new THREE.MeshBasicMaterial({ color: 0xff244d, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }),
  new THREE.MeshBasicMaterial({ color: 0xff647d, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false })
];
for (let i = 0; i < 64; i++) {
  const phase = Math.random() * Math.PI * 2;
  const radius = 0.8 + Math.random() * 0.8;
  const depthRadius = 0.45 + Math.random() * 0.45;
  const size = 0.014 + Math.random() * 0.022;
  const particle = new THREE.Mesh(particleGeometry, particleMaterials[i % particleMaterials.length]);
  particle.scale.setScalar(size);
  particle.userData = {
    angle: Math.random() * Math.PI * 2,
    radius,
    depthRadius,
    baseY: 0.12 + Math.random() * 3.45,
    phase,
    speed: 0.12 + Math.random() * 0.18,
    size
  };
  particles.add(particle);
}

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

function loadRiggedGoku() {
  const loader = new FBXLoader();
  loader.load('/models/goku-kneeling.fbx', (fbx) => {
    if (disposed) return;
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

    if (fbx.animations && fbx.animations.length) {
      samuraiMixer = new THREE.AnimationMixer(samuraiModel);
      // Mixamo "With Skin" FBX normally contains the character and its animation.
      // Use the first embedded clip; the console logs all clip names for verification.
      const clip = fbx.animations[0];
      kneelClipDuration = clip.duration;
      kneelAction = samuraiMixer.clipAction(clip);
      kneelAction.reset();
      kneelAction.setLoop(THREE.LoopOnce, 1);
      kneelAction.clampWhenFinished = true;
      kneelAction.play();
      kneelAction.paused = true;
      console.info(
        'BANKAI: Goku FBX loaded. Animation clips:',
        fbx.animations.map((item) => ({ name: item.name, duration: item.duration }))
      );
    } else {
      console.warn('BANKAI: Goku FBX loaded, but no embedded animation clip was found.');
      setHint('Goku loaded, but this FBX has no embedded animation. Check the Mixamo export settings.');
    }

    root.visible = false;
    updatePose(progress);
    alignSamuraiToPlatform();
    rigBasePosition.copy(samuraiModel.position);
    rigPositionCalibrated = true;
    setHint('Goku is ready. Start the session to begin the kneeling sequence.');
  }, undefined, (error) => {
    console.error('BANKAI: failed to load /models/goku-kneeling.fbx', error);
    setHint('Could not load Goku FBX. Check public/models/goku-kneeling.fbx and the browser console.');
  });
}

function updatePose(p) {
  progress = Math.max(0, Math.min(1, p));
  const bend = smooth(.02, .98, progress);
  const poseLabel = progress < .03 ? 'STANDING' : progress < .98 ? 'DESCENDING' : 'KNEELING';
  if ($('poseLabel').textContent !== poseLabel) $('poseLabel').textContent = poseLabel;

  // Keep the original procedural samurai as a fallback while the GLB loads.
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
    // The imported Mixamo clip is scrubbed by normalized Pomodoro progress.
    // Pausing the action prevents wall-clock playback; assigning action.time
    // makes the pose deterministic when the timer pauses, resumes, or resets.
    if (breathingBone) breathingBone.quaternion.copy(breathingBase);
    if (kneelAction && kneelClipDuration > 0 && samuraiMixer) {
      kneelAction.paused = true;
      kneelAction.time = Math.min(progress, 1) * kneelClipDuration;
      samuraiMixer.update(0);
    }
    if (rigPositionCalibrated) samuraiModel.position.copy(rigBasePosition);
    if (breathingBone) breathingBase.copy(breathingBone.quaternion);
  }

  ring.scale.setScalar(1 + bend*.32);
  ring.material.opacity = .25 + bend*.45;
}
updatePose(0);
renderTimer();
loadRiggedGoku();

function resize() {
  const w = mount.clientWidth || 400, h = mount.clientHeight || 500;
  baseCameraDistance = w < 500 ? 9.5 : 8.6;
  camera.aspect = w/h;
  camera.position.x = 0;
  camera.position.y = 1.8;
  camera.position.z = baseCameraDistance - cameraZoom(progress);
  camera.updateProjectionMatrix(); renderer.setSize(w,h,false);
}
window.addEventListener('resize', resize, eventOptions); resize();
const clock = new THREE.Clock();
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
  const delta = clock.getDelta();
  const t = clock.elapsedTime;
  updatePose(timerProgress());
  const particleRamp = smooth(.5, .75, progress);
  const auraRamp = smooth(.75, .95, progress);
  const climaxRamp = smooth(.95, 1, progress);
  auraMaterial.uniforms.uTime.value = t;
  const targetAuraIntensity = .1 + .22 * particleRamp + .56 * auraRamp + .62 * climaxRamp;
  auraIntensity = THREE.MathUtils.damp(auraIntensity, targetAuraIntensity, 5, delta);
  auraMaterial.uniforms.uIntensity.value = auraIntensity;
  const targetParticleIntensity = .1 + .22 * particleRamp + .35 * auraRamp + .25 * climaxRamp;
  particleIntensity = THREE.MathUtils.damp(particleIntensity, targetParticleIntensity, 5, delta);
  particleMaterials[0].opacity = particleIntensity;
  particleMaterials[1].opacity = Math.min(.9, particleIntensity * 1.2);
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
  for (const particle of particles.children) {
    const data = particle.userData;
    data.angle += data.speed * (1 + particleRamp * .6 + climaxRamp * 1.5) * delta;
    const angle = data.angle;
    particle.position.x = Math.cos(angle) * data.radius;
    particle.position.z = Math.sin(angle) * data.depthRadius;
    particle.position.y = data.baseY + Math.sin(t * (0.7 + climaxRamp) + data.phase) * (.04 + particleRamp * .06 + climaxRamp * .08);
    const pulse = .8 + .2 * Math.sin(t * 2 + data.phase);
    particle.scale.setScalar(data.size * (1 + particleRamp * .5 + climaxRamp * .65) * pulse);
  }
  renderer.render(scene,camera);
}
animate();

function dispose() {
  if (disposed) return;
  disposed = true;
  cancelAnimationFrame(animationFrame);
  cancelAnimationFrame(raf);
  appEvents.abort();
  renderer.dispose();
  if (audioContext && audioContext.state !== 'closed') {
    audioContext.close().catch(error => console.warn('Audio context cleanup failed:', error));
  }
}
window.addEventListener('pagehide', dispose, { once: true });
