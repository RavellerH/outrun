import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import assert from 'node:assert/strict'
const source=stripTypeScriptTypes(readFileSync('wheel.ts','utf8'))
const {createWheel}=await import('data:text/javascript,'+encodeURIComponent(source))
const elements={wheel:{getBoundingClientRect:()=>({width:200,height:200,left:0,top:0}),setPointerCapture(){}},rim:{style:{}},degrees:{}}
globalThis.document={getElementById:id=>elements[id]}
const wheel=createWheel(),el=elements.wheel
for(const direction of [1,-1]){
 wheel.reset()
 for(let arc=0;arc<10;arc++){
 const point=t=>({pointerId:arc,clientX:100+80*Math.cos(t),clientY:100+80*Math.sin(t)})
 el.onpointerdown(point(2.6))
 for(let j=1;j<=24;j++)el.onpointermove(point(2.6+direction*j*Math.PI/48))
 el.onlostpointercapture(point(0))
 for(let n=0;n<10;n++)wheel.input(0)
 assert.ok(Math.abs(wheel.input(0)+direction*Math.min(1,(arc+1)/8))<1e-6)
 }
 wheel.render(0)
 assert.equal(elements.degrees.textContent,direction>0?'+720°':'-720°')
 assert.equal(Math.abs(wheel.input(0,0)),1);for(let i=0;i<100;i++)wheel.input(0,8)
 assert.equal(Math.abs(wheel.input(0)),0)
}
console.log('PASS: both locks, angle wrap, re-grip, automatic centering')
wheel.reset()
const initial=wheel.input(1,0)
assert.ok(initial>0&&initial<.02)
for(let i=0;i<100;i++)wheel.input(1,0)
assert.equal(wheel.input(1,0),1)
wheel.reset()
for(let i=0;i<100;i++)wheel.input(-1,30)
assert.ok(Math.abs(wheel.input(-1,30))<.25)
console.log('PASS: progressive keyboard steering, full parking lock, high-speed sensitivity')

