import * as T from "three";

// Pooled skid marks and tire smoke/dust. Everything lives in a few instanced
// or point draws so the effects stay cheap on low-end GPUs.
export function createEffects(scene: T.Scene, mobile: boolean) {
  const skidCount = mobile ? 260 : 620;
  const skidGeometry = new T.PlaneGeometry(1, 1);
  skidGeometry.rotateX(-Math.PI / 2);
  const skid = new T.InstancedMesh(
    skidGeometry,
    new T.MeshBasicMaterial({
      color: 0x14151a,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    skidCount,
  );
  skid.frustumCulled = false;
  skid.renderOrder = 2;
  const hide = new T.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < skidCount; i++) skid.setMatrixAt(i, hide);
  skid.instanceMatrix.needsUpdate = true;
  scene.add(skid);
  let nextMark = 0;
  const dummy = new T.Object3D();

  const smokeCount = mobile ? 70 : 150;
  const positions = new Float32Array(smokeCount * 3);
  const colors = new Float32Array(smokeCount * 3);
  const sizes = new Float32Array(smokeCount);
  const alphas = new Float32Array(smokeCount);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new T.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new T.BufferAttribute(sizes, 1));
  geometry.setAttribute("aAlpha", new T.BufferAttribute(alphas, 1));
  const cloud = new T.Points(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float aSize;attribute float aAlpha;attribute vec3 aColor;
varying float vAlpha;varying vec3 vColor;
void main(){vAlpha=aAlpha;vColor=aColor;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=aSize*(330.0/max(1.0,-mv.z));gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `varying float vAlpha;varying vec3 vColor;
void main(){vec2 d=gl_PointCoord-0.5;float a=smoothstep(0.5,0.06,length(d));if(a*vAlpha<0.004)discard;gl_FragColor=vec4(vColor,a*vAlpha);}`,
    }),
  );
  cloud.frustumCulled = false;
  cloud.renderOrder = 3;
  scene.add(cloud);
  interface Puff {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    age: number;
    life: number;
    size: number;
    grow: number;
    r: number;
    g: number;
    b: number;
  }
  const puffs: Puff[] = [];
  let nextPuff = 0;
  const pool: (Puff | undefined)[] = [];

  function mark(
    x: number,
    y: number,
    z: number,
    heading: number,
    length: number,
    width: number,
    pitch: number,
  ) {
    if (length < 0.02) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(pitch, heading, 0, "YXZ");
    dummy.scale.set(width, 1, length);
    dummy.updateMatrix();
    skid.setMatrixAt(nextMark, dummy.matrix);
    nextMark = (nextMark + 1) % skidCount;
    skid.instanceMatrix.needsUpdate = true;
  }

  function puff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    grow: number,
    color: [number, number, number],
    life: number,
  ) {
    let p = pool[nextPuff];
    if (!p) {
      p = {
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0,
        size: 0,
        grow: 0,
        r: 0,
        g: 0,
        b: 0,
      };
      pool[nextPuff] = p;
    }
    nextPuff = (nextPuff + 1) % smokeCount;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.life = life;
    p.size = size;
    p.grow = grow;
    p.r = color[0];
    p.g = color[1];
    p.b = color[2];
    puffs.push(p);
  }

  let carry = 0;
  const trails = [
    { x: 0, z: 0, y: 0, on: false },
    { x: 0, z: 0, y: 0, on: false },
    { x: 0, z: 0, y: 0, on: false },
    { x: 0, z: 0, y: 0, on: false },
  ];
  return {
    clear() {
      for (const t of trails) t.on = false;
      puffs.length = 0;
      for (let i = 0; i < smokeCount; i++) alphas[i] = 0;
      geometry.attributes.aAlpha.needsUpdate = true;
    },
    // state.slide: 0..1 how hard the tires are sliding; loose: off-road.
    update(
      dt: number,
      s: {
        x: number;
        z: number;
        heading: number;
        speed: number;
        frontSlip: number;
        rearSlip: number;
        slide: number;
        loose: boolean;
        wet: number;
        sample: (x: number, z: number) => number;
      },
    ) {
      const c = Math.cos(s.heading),
        sn = Math.sin(s.heading);
      const vx = -sn * s.speed,
        vz = -c * s.speed;
      const spray = s.wet > 0.2 && Math.abs(s.speed) > 4;
      const dust = s.loose && !spray;
      const strength = Math.min(
        1,
        s.slide +
          (spray ? s.wet * 0.58 : 0) +
          (dust && Math.abs(s.speed) > 4 ? 0.28 : 0),
      );
      // Lay rubber only at the axle that exceeded its slip threshold.
      for (let i = 0; i < 4; i++) {
        const axle = i < 2 ? -1.28 : 1.46;
        const marking =
          (i < 2 ? s.frontSlip : s.rearSlip) > 0.105 &&
          Math.abs(s.speed) > 2 &&
          !dust &&
          !spray;
        const side = i % 2 ? 0.86 : -0.86,
          tx = s.x + side * c + axle * sn,
          tz = s.z - side * sn + axle * c;
        const trail = trails[i];
        if (!marking) {
          trail.on = false;
          continue;
        }
        if (!trail.on) {
          trail.x = tx;
          trail.z = tz;
          trail.y = s.sample(tx, tz);
          trail.on = true;
          continue;
        }
        const dx = tx - trail.x,
          dz = tz - trail.z,
          len = Math.hypot(dx, dz);
        if (len > 0.42) {
          mark(
            (tx + trail.x) / 2,
            (trail.y + s.sample(tx, tz)) / 2 + 0.028,
            (tz + trail.z) / 2,
            Math.atan2(-dx, -dz),
            len,
            Math.min(0.3, 0.17 + s.slide * 0.1),
            Math.atan2(s.sample(tx, tz) - trail.y, len),
          );
          trail.x = tx;
          trail.z = tz;
          trail.y = s.sample(tx, tz);
        }
      }
      // Smoke/dust rate scales with slide strength and speed.
      const rate =
        strength * (dust ? 26 : 34) * Math.min(1, Math.abs(s.speed) / 9);
      carry += rate * dt;
      let spawn = Math.floor(carry);
      carry -= spawn;
      while (spawn-- > 0) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const rear =
          spray || dust ? Math.random() < 0.72 : s.rearSlip >= s.frontSlip;
        const lx = side * 0.86,
          lz = rear ? 1.46 : -1.28;
        const px = s.x + lx * c + lz * sn,
          pz = s.z - lx * sn + lz * c;
        const py = s.sample(px, pz) + 0.14;
        const color: [number, number, number] = spray
          ? [0.55, 0.72, 0.86]
          : dust
            ? [0.72, 0.66, 0.5]
            : [0.74, 0.74, 0.77];
        puff(
          px + (Math.random() - 0.5) * 0.25,
          py,
          pz + (Math.random() - 0.5) * 0.25,
          vx * 0.22 + (Math.random() - 0.5) * 1.1,
          0.5 + Math.random() * 0.9,
          vz * 0.22 + (Math.random() - 0.5) * 1.1,
          dust ? 0.9 + Math.random() * 0.6 : 0.7 + Math.random() * 0.5,
          dust ? 1.7 : 1.3,
          color,
          spray
            ? 0.37
            : dust
              ? 1.0 + Math.random() * 0.7
              : 0.75 + Math.random() * 0.55,
        );
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        p.age += dt;
        if (p.age >= p.life) {
          puffs.splice(i, 1);
          continue;
        }
        const k = Math.exp(-dt * 2.4);
        p.vx *= k;
        p.vz *= k;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.size += p.grow * dt;
      }
      for (let i = 0; i < smokeCount; i++) {
        const p = puffs[i];
        if (!p) {
          alphas[i] = 0;
          sizes[i] = 0;
          continue;
        }
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
        colors[i * 3] = p.r;
        colors[i * 3 + 1] = p.g;
        colors[i * 3 + 2] = p.b;
        sizes[i] = p.size;
        const t = p.age / p.life;
        alphas[i] = Math.min(1, t * 8) * (1 - t) * (1 - t) * 0.78;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.aColor.needsUpdate = true;
      geometry.attributes.aSize.needsUpdate = true;
      geometry.attributes.aAlpha.needsUpdate = true;
    },
  };
}
