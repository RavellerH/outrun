import * as T from "three";

// The same triangle split is used for rendering, tire contact and scenery.
const cols = 256,
  rows = 224,
  stride = cols + 1;
const heights = new Float32Array(stride * (rows + 1));
const smooth = (a: number, b: number, x: number) =>
  T.MathUtils.smoothstep(x, a, b);
for (let j = 0; j <= rows; j++)
  for (let i = 0; i <= cols; i++) {
    const x = i * 5 - 640,
      d = 1440 - j * 5;
    const climb = 64 * smooth(445, 960, d);
    const wild = smooth(65, 285, Math.abs(x));
    const high = smooth(1025, 1380, d);
    const fade = smooth(440, 600, d) * (1 - smooth(860, 965, d));
    const waves =
      8 * Math.sin(x / 105 + d / 69) +
      5 * Math.cos(d / 48 - x / 76) +
      1.6 * Math.sin(x / 30 + d / 29);
    const rough =
      0.16 * Math.sin(x / 9) * Math.cos(d / 7) + 0.07 * Math.cos(x / 4 + d / 5);
    heights[j * stride + i] =
      climb +
      high * 27 +
      fade * (1.4 * Math.sin(d / 42) + 1.1 * Math.cos(x / 38)) +
      smooth(410, 690, d) *
        Math.max(wild, high) *
        (0.42 * waves + 0.56 * rough + 5 * Math.sin(d / 125 + x / 154));
  }
export function elevation(x: number, z: number) {
  if (z >= -320) return 0;
  const u = Math.min(cols, Math.max(0, (x + 640) / 5)),
    v = Math.min(rows, Math.max(0, (z + 1440) / 5));
  const i = Math.min(cols - 1, Math.floor(u)),
    j = Math.min(rows - 1, Math.floor(v)),
    k = i + j * stride;
  const a = u - i,
    b = v - j;
  return a + b <= 1
    ? heights[k] * (1 - a - b) + heights[k + 1] * a + heights[k + stride] * b
    : heights[k + stride + 1] * (a + b - 1) +
        heights[k + 1] * (1 - b) +
        heights[k + stride] * (1 - a);
}
export function highlands(scene: T.Scene, mobile: boolean, meadow?: T.Texture) {
  const canvas = document.createElement("canvas");
  canvas.width = mobile ? 2048 : 4096;
  canvas.height = (canvas.width * 7) / 8;
  const g = canvas.getContext("2d")!;
  const scale = canvas.width / 1280;
  g.scale(scale, scale);
  g.translate(640, 1440);
  g.fillStyle = "#78894f";
  g.fillRect(-640, -1440, 1280, 1120);
  let seed = 821;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 16000; i++) {
    g.fillStyle = i % 2 ? "#314f3619" : "#d7bb7922";
    g.beginPath();
    g.ellipse(
      rand() * 1280 - 640,
      -320 - rand() * 1120,
      rand() * 14,
      rand() * 7,
      rand() * 3,
      0,
      Math.PI * 2,
    );
    g.fill();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const geo = new T.PlaneGeometry(1280, 1120, cols, rows);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -880);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heights[i]);
  geo.computeVertexNormals();
  const material = new T.MeshStandardMaterial({ map: tex, roughness: 1 });
  material.name = "Highlands";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec2 field;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nfield=position.xz;",
      );
    shader.uniforms.meadow = { value: meadow };
    shader.fragmentShader =
      "uniform sampler2D meadow;\n" +
      "varying vec2 field;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
 vec2 grain=floor(field*16.);
 float vegetation=smoothstep(.012,.055,diffuseColor.g-diffuseColor.b)*smoothstep(-.035,.01,diffuseColor.g-diffuseColor.r);
 float patchTone=sin(field.x*.068+sin(field.y*.16))*sin(field.y*.085+sin(field.x*.13));
 vec3 fieldDetail=texture2D(meadow,field*.047).rgb;
 float textureVariation=dot(fieldDetail-vec3(.446,.381,.143),vec3(.95,1.42,.64));
 diffuseColor.rgb*=1.+clamp(textureVariation,-.52,.52)*mix(.21,1.,vegetation);
 diffuseColor.rgb*=1.+vegetation*(.24*patchTone+.11*sin(field.x*.78+field.y*.37));
 diffuseColor.rgb*=.94+.12*(fract(52.982*fract(dot(grain,vec2(.06711,.00584))))-.5)*(1.-smoothstep(.4,2.,length(fwidth(field))*16.));
 `,
      );
  };
  scene.add(new T.Mesh(geo, material));
  return g;
}
