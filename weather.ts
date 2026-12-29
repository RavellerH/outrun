import * as T from "three";
import { Climate } from "./climate";
import { windscreen } from "./windscreen";

export function weatherSystem(
  scene: T.Scene,
  sky: T.Mesh<T.SphereGeometry, T.ShaderMaterial>,
  sun: T.DirectionalLight,
  car: T.Group,
  cockpit: T.Group,
  road: T.MeshStandardMaterial,
  mobile: boolean,
) {
  const state = new Climate();
  const select = (id: string) =>
    document.getElementById(id) as HTMLSelectElement;
  const modes = ["period", "weather", "lights", "wipers"].map(select);
  const readout = document.getElementById("conditions")!;
  const [period, weather, lights, wipers] = modes;
  for (const mode of modes) mode.onchange = () => mode.blur();
  const uniforms = {
    climate: { value: new T.Vector4() },
    driver: { value: new T.Vector4() },
    running: { value: 0 },
    skyTime: { value: 0 },
    sunAltitude: { value: 0.45 },
  };
  const hemi = scene.children.find(
    (o) => o instanceof T.HemisphereLight,
  ) as T.HemisphereLight;
  const fog = scene.fog as T.FogExp2;
  const night = new T.Color(0x162745),
    day = new T.Color(0xd9e1e9),
    dusk = new T.Color(0xf8ac77),
    overcast = new T.Color(0x919eaa);
  const moon = new T.Color(0x94baff),
    gold = new T.Color(0xff9c56),
    white = new T.Color(0xffebcf);
  const cloudLight = new T.Color(0xaabdd6),
    blue = new T.Color(0x799bda);
  const wipe = windscreen(cockpit, mobile);
  Object.assign(sky.material.uniforms, uniforms);
  sky.material.fragmentShader =
    "uniform vec4 climate;uniform float skyTime,sunAltitude;\n" +
    sky.material.fragmentShader
      .replace("vec3(-.32,.16,-1.)", "vec3(-.32,sunAltitude,-1.)")
      .replace(
        "vec2 q=p.xz/(.04+h)*1.45;",
        "vec2 q=p.xz/(.04+h)*1.45+vec2(skyTime*.006,0.);",
      )
      .replace(
        "gl_FragColor=vec4(c,1.);",
        `
 float day=climate.x,cover=climate.y;
 vec3 dusk=mix(vec3(1.,.49,.24),vec3(.21,.22,.42),smoothstep(0.,.44,h));
 vec3 dark=mix(vec3(.12,.18,.29),vec3(.015,.034,.095),smoothstep(.0,.42,h));
 float stars=step(.998,hash(floor(p.xz/(.05+h)*370.)))*smoothstep(.05,.32,h);
 float lunar=distance(p,normalize(vec3(.33,.36,-1.)));
 dark+=vec3(.63,.75,1.)*(stars*.68+.32*exp(-10.*lunar)+1.-smoothstep(.023,.025,lunar));
 c=mix(dark,c,day);
 c=mix(c,dusk+vec3(.44,.29,.12)*exp(-6.*d),climate.w*.82);
 vec3 storm=mix(vec3(.085,.13,.205),vec3(.59,.65,.71),day)*(.64+.54*n-.32*h);
 gl_FragColor=vec4(mix(c,storm,cover),1.);`,
      );
  // Road-dependent sky, window and lamp reflections. No second scene render.
  function asphalt(material: T.MeshStandardMaterial, hills: boolean) {
    const previous = material.onBeforeCompile;
    material.customProgramCacheKey = () => (hills ? "wet-pass" : "wet-city");
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader =
        "uniform vec4 climate, driver;uniform float running;\n" +
        shader.fragmentShader
          .replace(
            "#include <opaque_fragment>",
            `
    vec2 wp=${hills ? "field" : "worldP.xz"};
    float wetness=climate.z;
    float darkness=1.-climate.x;
    bool paved=${hills ? "vegetation<.45" : "worldP.y>.002 && worldP.y<.018"};
    ${
      hills
        ? ""
        : `if(worldP.y>=.018 && worldP.y<.042)outgoingLight+=diffuseColor.rgb*darkness*.28; if(worldP.y>3. && diffuseColor.r<.045 && diffuseColor.b>.08){
     float pane=fract(sin(dot(floor(worldP/vec3(2.,3.,2.)),vec3(39.,7.,19.)))*1321.);
     outgoingLight+=vec3(.9,.46,.16)*darkness*step(.61,pane);
    }`
    }
    if(paved){
      vec2 rel=wp-driver.xy;
      vec2 local=vec2(dot(rel,vec2(-driver.w,driver.z)),dot(rel,driver.zw));
      float laneDist=abs(abs(wp.x)-101.);
      float lamp=0.;
      if(abs(wp.y)<200.&&laneDist<15.){
        float along=mod(wp.y+190.+16.,32.)-16.;
        lamp=exp(-.023*(laneDist*laneDist+along*along))*darkness;
        outgoingLight+=lamp*vec3(.095,.068,.035);
      }
      if(wetness>.005){
        vec3 ray=normalize(vViewPosition);
        float grazing=1.-abs(dot(ray,normal));
        vec3 hashSeed=fract(floor(wp.xyx*vec3(29.,52.,17.))*vec3(.1031,.103,.0973));
        hashSeed+=dot(hashSeed,hashSeed.yzx+33.33);
        float sparkle=fract((hashSeed.x+hashSeed.y)*hashSeed.z);
        float ripples=mix(sparkle,.5,smoothstep(.035,.24,length(fwidth(wp))));
        float pool=.6+.22*sin(wp.x*.84+sin(wp.y*1.7))+.18*ripples;
        vec3 reflected=mix(vec3(.023,.052,.106),vec3(.45,.57,.69),climate.x);
        reflected+=vec3(.84,.51,.21)*climate.w;
        outgoingLight*=1.-wetness*.45;
        outgoingLight+=wetness*pool*(reflected*pow(grazing,3.)*.68+lamp*vec3(.31,.21,.13));
        if(laneDist<12.&&abs(wp.y)<200.){
          vec2 sight=wp-cameraPosition.xz;
          vec2 virtualLamp=wp+sight*(7.34/max(.35,cameraPosition.y));
          vec2 error=vec2(abs(virtualLamp.x)-103.9,mod(virtualLamp.y+206.,32.)-16.);
          float reflection=exp(-.32*error.x*error.x-.025*error.y*error.y);
          outgoingLight+=darkness*wetness*vec3(1.,.66,.29)*reflection*(.35+ripples);
        }
        float streak=exp(-5.*pow(abs(abs(local.x)-.72),2.))*(1.-smoothstep(2.,6.,-local.y))*smoothstep(2.,2.5,-local.y);
        outgoingLight+=vec3(.9,.008,.002)*wetness*running*streak*(.14+.56*ripples);
      }
    }
    #include <opaque_fragment>`,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            `#include <roughnessmap_fragment>
    if(${hills ? "vegetation<.45" : "worldP.y>.002 && worldP.y<.018"})roughnessFactor=mix(roughnessFactor,.19,climate.z);`,
          );
    };
  }
  asphalt(road, false);
  scene.traverse((o) => {
    if (o instanceof T.Mesh && o.material.name === "Highlands")
      asphalt(o.material, true);
  });
  const rig = new T.Group();
  scene.add(rig);
  const lenses = new T.MeshBasicMaterial({
    color: 0xedfaff,
    toneMapped: false,
  });
  const headlights = new T.Group();
  car.add(headlights);
  for (const sign of [-1, 1]) {
    const lens = new T.Mesh(new T.BoxGeometry(0.35, 0.063, 0.068), lenses);
    lens.position.set(sign * 0.747, 0.652, -2.075);
    lens.rotation.y = -sign * 0.45;
    headlights.add(lens);
  }
  // One combined low beam avoids two spotlight passes on every surface.
  const beam = new T.SpotLight(0xfff5de, 0, 68, 0.395, 0.72, 1.22);
  rig.add(beam, beam.target);
  beam.position.set(0, 0.73, -2.23);
  beam.target.position.set(0, -1.85, -26);
  const lampPositions: number[] = [];
  for (const side of [-1, 1])
    for (let z = -190; z < 200; z += 32) {
      if (side === 1 && Math.abs(z - 75) < 14) continue;
      lampPositions.push(103.9 * side, 7.34, z);
    }
  const fixtures = new T.BufferGeometry();
  fixtures.setAttribute(
    "position",
    new T.Float32BufferAttribute(lampPositions, 3),
  );
  const glow = new T.Points(
    fixtures,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms,
      vertexShader: `varying float intensity;uniform vec4 climate;void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*p;
      intensity=(1.-climate.x)*(1.-smoothstep(70.,220.,-p.z));
      gl_PointSize=clamp(1050./max(1.,-p.z),4.,112.);
   }`,
      fragmentShader: `varying float intensity;void main(){
     float r=length(gl_PointCoord-.5);
     gl_FragColor=vec4(1.,.84,.58,intensity*(exp(-8.*r)+1.-smoothstep(.045,.1,r)));
   }`,
    }),
  );
  scene.add(glow);
  const count = mobile ? 1050 : 2500;
  const lines = new T.BufferGeometry(),
    vertices = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = Math.random() * 34,
      y = Math.random() * 15,
      z = Math.random() * 34;
    vertices.set([x, y, z, x, y, z], i * 6);
  }
  lines.setAttribute("position", new T.BufferAttribute(vertices, 3));
  const rain = new T.LineSegments(
    lines,
    new T.ShaderMaterial({
      uniforms: { elapsed: { value: 0 }, amount: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float elapsed;varying float fade;void main(){
 vec3 p=position+vec3(1.7,-17.,.6)*elapsed;
 vec3 size=vec3(34.,15.,34.);
 
 vec3 around=mod(p-cameraPosition+.5*size,size)-.5*size;
 around+=float(gl_VertexID%2)*vec3(-.034,.32,-.012);fade=smoothstep(1.45,3.,length(around))*(1.-smoothstep(12.,17.,length(around)));
 gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+around,1.);
 }`,
      fragmentShader: `uniform float amount;varying float fade;void main(){gl_FragColor=vec4(.78,.87,1.,amount*.42*fade);}`,
    }),
  );
  rain.frustumCulled = false;
  scene.add(rain);
  let last = "";
  function update(dt: number, inside: boolean, brake: boolean) {
    state.step(dt, period.value, weather.value, lights.value, wipers.value);
    const { time, daylight: d, cloud: c, wet, rain: r, warmth: w } = state;
    uniforms.climate.value.set(d, c, wet, w);
    uniforms.skyTime.value = time;
    uniforms.sunAltitude.value =
      0.055 + 0.63 * Math.cos(((state.hour - 12) * Math.PI) / 12);
    glow.visible = d < 0.99;
    const heading = car.rotation.y;
    uniforms.driver.value.set(
      car.position.x,
      car.position.z,
      -Math.sin(heading),
      -Math.cos(heading),
    );
    uniforms.running.value = brake ? 1 : state.lights ? 0.52 : 0.09;
    hemi.intensity = 0.41 + 1.31 * d + 0.29 * c * d;
    hemi.color.copy(blue).lerp(cloudLight, d);
    sun.color.copy(moon).lerp(white, d).lerp(gold, w);
    sun.intensity = (0.21 + 2.85 * d) * (1 - 0.88 * c);
    fog.color
      .copy(night)
      .lerp(day, d)
      .lerp(dusk, w * 0.75)
      .lerp(overcast, c * d);
    fog.density = 0.0018 + 0.0022 * c + 0.003 * r;
    rig.position.copy(car.position);
    rig.quaternion.copy(car.quaternion);
    headlights.visible = state.lights;
    beam.intensity = state.lights ? 690 : 0;
    rain.visible = r > 0.012;
    rain.material.uniforms.elapsed.value = time;
    rain.material.uniforms.amount.value = r;
    wipe(dt, state, inside);
    const clock = Math.floor(state.hour * 60);
    const summary =
      String(Math.floor(clock / 60)).padStart(2, "0") +
      ":" +
      String(clock % 60).padStart(2, "0") +
      " · " +
      (r > 0.15 ? "Rain" : c > 0.4 ? "Cloudy" : "Clear") +
      " · Lights " +
      (state.lights ? "on" : "off");
    if (last !== summary) {
      readout.textContent = last = summary;
    }
  }
  return {
    state,
    update,
    cycle(code: string) {
      const index = ["KeyT", "KeyH", "KeyL", "KeyV"].indexOf(code);
      if (index < 0) return;
      const mode = modes[index];
      mode.selectedIndex = (mode.selectedIndex + 1) % mode.length;
      const tip = document.getElementById("weatherTip")!;
      tip.textContent = mode.getAttribute("aria-label") + " · " + mode.value;
      tip.getAnimations().forEach((a) => a.cancel());
      tip.animate(
        [{ opacity: 1 }, { opacity: 1, offset: 0.78 }, { opacity: 0 }],
        { duration: 1750 },
      );
    },
  };
}
