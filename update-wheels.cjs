const fs=require('fs')
let s=fs.readFileSync('main.ts','utf8').replace(/\r/g,'')
s='import {axle,radius} from "./axles"\n'+s.replace(/  for \(const z of \[-1.43,[\s\S]*?\n\}\nconst shade/,'}\nconst shade')
.replace(/const tireCorrection[\s\S]*?new GLTFLoader/,'new GLTFLoader')
.replace(/\/\/ The supplied GLB[\s\S]*?\n        \};/,`// Remove the baked tire and spoke surfaces from the single-piece coupe.
paint.onBeforeCompile=shader=>{
 shader.vertexShader="varying vec3 shellPos;\\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\\nshellPos=position*vec3(-2.54,2.43,-2.43)+vec3(0.,.668,0.);")
 shader.fragmentShader="varying vec3 shellPos;\\n"+shader.fragmentShader.replace("#include <clipping_planes_fragment>","#include <clipping_planes_fragment>\\nvec2 arch=shellPos.yz-vec2(.36,shellPos.z<0.?-1.28:1.46); if(abs(shellPos.x)>.54 && dot(arch,arch)<.156816)discard;")
};`)
.replace(/    const rubber = new T.Mesh[\s\S]*?return \{ x, z, patch, rubber, height: 0 \};/,'    return { x, z, patch, ...axle(x,z,contact), height:0 };')
.replace('for (const t of tires) t.height = 0.011;', 'for(const t of tires){ t.height=.011;t.spin=t.oldSpin=t.steer=t.oldSteer=0 }')
.replace('  world.step();',`  world.step();
  const end=body.translation(),mid=(angle+prev.a)*.5
  const travel=-(end.x-p.x)*Math.sin(mid)-(end.z-p.z)*Math.cos(mid)
  const across=(end.x-p.x)*Math.cos(mid)-(end.z-p.z)*Math.sin(mid)
  for(const tire of tires){
    tire.oldSteer=tire.steer;tire.oldSpin=tire.spin
    // Ackermann geometry: the inside front wheel follows a tighter turn.
    const tangent=Math.tan(steeringAngle)
    tire.steer=tire.z<0?Math.atan(tangent/(1+tire.x*tangent/2.74)):0
    const da=angle-prev.a
    const distance=(travel+tire.x*da)*Math.cos(tire.steer)-(across+tire.z*da)*Math.sin(tire.steer)
    tire.spin-=distance/radius
  }`)
.replace('t.rubber.position.y = t.height + 0.345;',`t.pivot.position.y=t.height+radius
t.pivot.rotation.y=T.MathUtils.lerp(t.oldSteer,t.steer,alpha)
t.rotor.rotation.x=T.MathUtils.lerp(t.oldSpin,t.spin,alpha)
t.patch.rotation.order='YXZ';t.patch.rotation.y=t.pivot.rotation.y`)
.replace(/  tireCorrection.set[\s\S]*?  car.visible/,'  car.visible')
fs.writeFileSync('main.ts',s)
