import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import assert from 'node:assert/strict'
const source=stripTypeScriptTypes(readFileSync('drift.ts','utf8'))
const {DriftScore}=await import('data:text/javascript,'+encodeURIComponent(source))
const d=new DriftScore()
for(let i=0;i<120;i++)assert.equal(d.step(1/60,20,.8,.3,false),0)
assert.ok(d.chain>150&&d.mult>1.8)
let bank=0
for(let i=0;i<80;i++){const b=d.step(1/60,20,0,0,false);if(b){bank=b;break}}
assert.ok(bank>150&&d.total===bank&&d.best===bank&&d.chain===0)
const e=new DriftScore()
for(let i=0;i<60;i++)e.step(1/60,30,.9,.3,false)
assert.ok(e.step(1/60,3,.9,.3,false)===0&&e.chain>0)
console.log('PASS: drift chain, multiplier, bank and low-speed cancel')
