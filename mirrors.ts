import * as T from "three";

// Mirror images stay on the GPU. Each glass has its own optical center and frustum.
export function createMirrors(mobile: boolean) {
  const overlay = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  ortho.position.z = 1;
  const plane = new T.PlaneGeometry(1, 1);
  const mirrors = [-1, 0, 1].map((side) => {
    const ratio = side ? 1.92 : 4.05;
    const width = side ? (mobile ? 192 : 320) : mobile ? 320 : 480;
    const target = new T.WebGLRenderTarget(width, Math.round(width / ratio));
    const lens = new T.PerspectiveCamera(side ? 34 : 18, ratio, 0.08, 950);
    const material = new T.ShaderMaterial({
      uniforms: {
        feed: { value: target.texture },
        size: { value: new T.Vector2() },
        reverse: { value: false },
      },
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform sampler2D feed;uniform vec2 size;uniform bool reverse;
 void main(){
 float r=min(16.,size.y*.23);
 vec2 q=abs((p-.5)*size)-size*.5+r;
 float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;
 if(d>0.)discard;
 vec3 image=texture2D(feed,vec2(reverse?p.x:1.-p.x,p.y)).rgb;
 vec3 trim=mix(vec3(.008,.012,.018),vec3(.14,.17,.19),smoothstep(-1.7,0.,d));
 gl_FragColor=vec4(mix(image,trim,smoothstep(-4.5,-3.,d)),1.);
 #include <colorspace_fragment>
 }`,
    });
    const glass = new T.Mesh(plane, material);
    overlay.add(glass);
    return { side, ratio, target, lens, glass };
  });
  let active = false,
    index = 0,
    stamp = -Infinity,
    invalid = true;
  return {
    invalidate() {
      invalid = true;
    },
    capture(
      renderer: T.WebGLRenderer,
      scene: T.Scene,
      car: T.Group,
      cockpit: T.Group,
      tires: T.Group,
      x: number,
      z: number,
      heading: number,
      t: number,
      show: boolean,
      moving: boolean,
      quality: number,
    ) {
      if (!show) {
        active = false;
        return;
      }
      const refresh = invalid || !active;
      active = true;
      invalid = false;
      if (
        !refresh &&
        t - stamp < (moving ? (quality < 0.8 ? 30 : mobile ? 15 : 14) : 280)
      )
        return;
      stamp = t;
      const old = [car.visible, cockpit.visible, tires.visible];
      cockpit.visible = tires.visible = false;
      const next = index++ % 3;
      for (const [i, m] of mirrors.entries()) {
        if (!refresh && i !== next) continue;
        const { side, lens, target } = m;
        const dx = side * 1.13,
          dz = side ? -0.56 : 1.98;
        lens.position.set(
          x + dx * Math.cos(heading) + dz * Math.sin(heading),
          (side ? 1.12 : 1.42) +
            cockpit.position.y -
            dz * Math.sin(cockpit.rotation.x) +
            dx * Math.sin(cockpit.rotation.z),
          z - dx * Math.sin(heading) + dz * Math.cos(heading),
        );
        lens.rotation.set(
          (side ? -0.155 : -0.063) - cockpit.rotation.x,
          heading + Math.PI + side * 0.415,
          0,
          "YXZ",
        );
        car.visible = !!side;
        renderer.setRenderTarget(target);
        renderer.render(scene, lens);
      }
      renderer.setRenderTarget(null);
      [car.visible, cockpit.visible, tires.visible] = old;
    },
    draw(renderer: T.WebGLRenderer, reverse: boolean) {
      if (!active) return;
      const w = innerWidth,
        h = innerHeight;
      for (const { side, ratio, glass } of mirrors) {
        const width = side
          ? Math.min(216, w * 0.18, h * 0.315)
          : Math.min(354, w * 0.265, h * 0.59);
        const height = width / ratio;
        const cx = side ? w * 0.5 + side * (w * 0.48 - width / 2) : w * 0.5;
        const cy = side
          ? h * 0.414
          : w < 600
            ? Math.max(113, h * 0.19)
            : h < 500
              ? height * 0.5 + 8
              : height * 0.5 + 16;
        glass.scale.set((2 * width) / w, (2 * height) / h, 1);
        glass.position.set(
          (reverse ? -1 : 1) * ((2 * cx) / w - 1),
          1 - (2 * cy) / h,
          0,
        );
        glass.material.uniforms.size.value.set(width, height);
        glass.material.uniforms.reverse.value = reverse;
      }
      renderer.autoClear = false;
      renderer.render(overlay, ortho);
      renderer.autoClear = true;
    },
  };
}

// Camera faces local +Z. The displayed image is mirrored, so positive local X is screen right.
export function backup(
  camera: T.PerspectiveCamera,
  x: number,
  z: number,
  heading: number,
  steer: number,
  canvas: HTMLCanvasElement,
) {
  const w = innerWidth,
    h = innerHeight,
    pitch = 0.48,
    height = 0.91;
  camera.position.set(
    x + 2.32 * Math.sin(heading),
    height,
    z + 2.32 * Math.cos(heading),
  );
  camera.rotation.set(-pitch, heading + Math.PI, 0, "YXZ");
  camera.fov = Math.max(
    73,
    Math.min(122, (2 * Math.atan(1.46 / camera.aspect) * 180) / Math.PI),
  );
  camera.updateProjectionMatrix();
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);
  const focal = (h * 0.5) / Math.tan((camera.fov * Math.PI) / 360);
  const k = Math.tan(steer) / 2.74;
  function point(s: number, offset: number) {
    const a = -s * k;
    const dx =
      (Math.abs(k) < 1e-6 ? 0 : (Math.cos(a) - 1) / k) +
      0.86 * Math.sin(a) +
      offset * Math.cos(a);
    const dz =
      (Math.abs(k) < 1e-6 ? s : -Math.sin(a) / k) +
      0.86 * (Math.cos(a) - 1) -
      offset * Math.sin(a);
    const depth = height * Math.sin(pitch) + dz * Math.cos(pitch);
    ctx.lineTo(
      w / 2 + (focal * dx) / depth,
      h / 2 +
        (focal * (height * Math.cos(pitch) - dz * Math.sin(pitch))) / depth,
    );
  }
  ctx.lineWidth = w < 900 ? 2.5 : 4;
  ctx.lineJoin = "round";
  ctx.shadowColor = "#081121";
  ctx.shadowBlur = 3;
  for (const [from, to, color] of [
    [0.38, 0.85, "#ff534c"],
    [0.85, 1.8, "#ffce42"],
    [1.8, 4, "#62ffc6"],
  ] as const) {
    ctx.strokeStyle = color;
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      for (let j = 0; j <= 22; j++)
        point(from + ((to - from) * j) / 22, sign * 1.08);
      point(to, sign * 0.76);
      ctx.stroke();
    }
  }
}
