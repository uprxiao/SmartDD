import assert from 'node:assert/strict'
import {category_totals,grand_total} from './f3-batch-totals.mjs'
import {readFileSync} from 'node:fs'
const cases=JSON.parse(readFileSync(new URL('cases.json',import.meta.url),'utf8'))
for (const {rows,expected,total} of cases.valid){
  const input=rows.map(([name,q])=>Object.freeze([name,BigInt(q)]))
  const before=input.slice()
  const result=category_totals(input)
  assert(result instanceof Map)
  assert.deepEqual([...result],expected.map(([name,q])=>[name,BigInt(q)]))
  assert.equal(grand_total(input),BigInt(total))
  assert.deepEqual(input,before)
  assert(input.every((r,i)=>r===before[i]))
  assert(!Object.isFrozen(input))
}
const good=Object.freeze(['ok',1n])
let rejects=0
for(const fn of [category_totals,grand_total]){
  for (const [arg,name] of [
    [Object.freeze([good]),'TypeError'],[null,'TypeError'],[{},'TypeError'],[[good,['a',1n]],'TypeError'],
    [[good,Object.freeze(['ab'])],'ValueError'],[[good,Object.freeze(['a',1n,2n])],'ValueError'],
    [[good,Object.freeze(['a',-1n])],'ValueError'],[[good,Object.freeze(['',1n])],'ValueError'],
    [[good,Object.freeze([2n,1n])],'TypeError'],[[good,Object.freeze(['a',true])],'TypeError'],
    [[good,Object.freeze(['a',1])],'TypeError'],[[good,Object.freeze(['a','1'])],'TypeError'],
    ...cases.invalid.map(name=>[[good,Object.freeze([name,0n])],'ValueError'])
  ]){
    assert.throws(()=>fn(arg),{name})
    rejects++
  }
}
console.log(JSON.stringify({valid:cases.valid.length,invalid:rejects}))
