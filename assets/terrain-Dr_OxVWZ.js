import{$ as e,ct as t,nt as n,pn as r,u,vt as a}from"./GLTFLoader-tymMFKyV.js";var o=256,s=224,c=257,l=new Float32Array(c*225),i=(t,n,r)=>e.smoothstep(r,t,n);for(let e=0;e<=s;e++)for(let t=0;t<=o;t++){let n=t*5-640,r=1440-e*5,u=64*i(445,960,r),a=i(65,285,Math.abs(n)),o=i(1025,1380,r),s=i(440,600,r)*(1-i(860,965,r)),d=8*Math.sin(n/105+r/69)+5*Math.cos(r/48-n/76)+1.6*Math.sin(n/30+r/29),f=.16*Math.sin(n/9)*Math.cos(r/7)+.07*Math.cos(n/4+r/5);l[e*c+t]=u+o*27+s*(1.4*Math.sin(r/42)+1.1*Math.cos(n/38))+i(410,690,r)*Math.max(a,o)*(.42*d+.56*f+5*Math.sin(r/125+n/154))}function d(e,t){if(t>=-320)return 0;let n=Math.min(o,Math.max(0,(e+640)/5)),r=Math.min(s,Math.max(0,(t+1440)/5)),u=Math.min(255,Math.floor(n)),a=Math.min(223,Math.floor(r)),i=u+a*c,d=n-u,f=r-a;return d+f<=1?l[i]*(1-d-f)+l[i+1]*d+l[i+c]*f:l[i+c+1]*(d+f-1)+l[i+1]*(1-f)+l[i+c]*(1-d)}function f(e,c,i){let d=document.createElement(`canvas`);d.width=c?2048:4096,d.height=d.width*7/8;let f=d.getContext(`2d`),p=d.width/1280;f.scale(p,p),f.translate(640,1440),f.fillStyle=`#78894f`,f.fillRect(-640,-1440,1280,1120);let m=821,h=()=>(m=m*16807%0x7fffffff)/0x7fffffff;for(let e=0;e<16e3;e++)f.fillStyle=e%2?`#314f3619`:`#d7bb7922`,f.beginPath(),f.ellipse(h()*1280-640,-320-h()*1120,h()*14,h()*7,h()*3,0,Math.PI*2),f.fill();let g=new u(d);g.colorSpace=r,g.anisotropy=4;let _=new a(1280,1120,o,s);_.rotateX(-Math.PI/2),_.translate(0,0,-880);let v=_.attributes.position;for(let e=0;e<v.count;e++)v.setY(e,l[e]);_.computeVertexNormals();let y=new t({map:g,roughness:1});return y.name=`Highlands`,y.onBeforeCompile=e=>{e.vertexShader=`varying vec2 field;
`+e.vertexShader.replace(`#include <begin_vertex>`,`#include <begin_vertex>
field=position.xz;`),e.uniforms.meadow={value:i},e.fragmentShader=`uniform sampler2D meadow;
varying vec2 field;
`+e.fragmentShader.replace(`#include <map_fragment>`,`#include <map_fragment>
 vec2 grain=floor(field*16.);
 float vegetation=smoothstep(.012,.055,diffuseColor.g-diffuseColor.b)*smoothstep(-.035,.01,diffuseColor.g-diffuseColor.r);
 float patchTone=sin(field.x*.068+sin(field.y*.16))*sin(field.y*.085+sin(field.x*.13));
 vec3 fieldDetail=texture2D(meadow,field*.047).rgb;
 float textureVariation=dot(fieldDetail-vec3(.446,.381,.143),vec3(.95,1.42,.64));
 diffuseColor.rgb*=1.+clamp(textureVariation,-.52,.52)*mix(.21,1.,vegetation);
 diffuseColor.rgb*=1.+vegetation*(.24*patchTone+.11*sin(field.x*.78+field.y*.37));
 diffuseColor.rgb*=.94+.12*(fract(52.982*fract(dot(grain,vec2(.06711,.00584))))-.5)*(1.-smoothstep(.4,2.,length(fwidth(field))*16.));
 `)},e.add(new n(_,y)),f}export{f as n,d as t};