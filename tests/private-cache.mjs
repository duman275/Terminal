import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8')
let scans=0, requests=0, reads=0, locked=false, offline=false, full=false
const saved=new Map()
const cache={
  async keys(){scans++;return [...saved.keys()]},
  async delete(k){return saved.delete(k)},
  async match(k){return saved.get(k)?.clone()},
  async put(k,r){if(full)throw Error('quota'); saved.set(k,r)}
}
const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
const ctx=vm.createContext({crypto,Response,URL,TextEncoder,Uint8Array,Blob,DecompressionStream,
 self:{registration:{scope:'https://test.invalid/'}}, caches:{open:async()=>cache},
 pKey:async()=>{reads++;return locked?null:key},
 fetch:async()=>{requests++;if(offline)throw Error('offline');return new Response(blob)}})
vm.runInContext('const VERSION="test";'+sw.slice(sw.indexOf('const pType'),sw.indexOf('/* v468')),ctx)
const path='icons/brand/cyra/test.jpg',url=new URL(path,ctx.self.registration.scope)
const iv=crypto.getRandomValues(new Uint8Array(12))
const packed=await new Response(new Blob(['demo']).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
const blob=new Blob([iv,await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(path)},key,packed)])
const get=()=>ctx.priv(null,url,path)
for(const result of await Promise.all([get(),get(),get()]))assert.equal(await result.text(),'demo')
assert.equal(requests,1);assert.equal(reads,3)
offline=true
assert.equal(await (await get()).text(),'demo')
assert.equal(requests,1)
locked=true;assert.equal((await get()).status,404)
locked=false;saved.clear();assert.equal((await get()).status,404)
offline=false;full=true;assert.equal(await (await get()).text(),'demo')
assert.equal(saved.size,0)
full=false
for(const [limit,size] of [[1500,100],[500,140000]]){
  scans=0; saved.clear()
  await Promise.all(Array.from({length:limit+1},(_,i)=>ctx.storePhoto(cache,'photo'+i,new ArrayBuffer(size))))
  assert(saved.size<=limit && saved.has('photo'+limit))
  assert(!saved.has('photo0'))
  assert.equal(scans,2)
  full=true
  await ctx.storePhoto(cache,'failed',new ArrayBuffer(size))
  full=false
  await ctx.storePhoto(cache,'retry',new ArrayBuffer(size))
  assert.equal(scans,3)
  assert(saved.has('retry') && !saved.has('failed'))
}
await ctx.storePhoto(cache,'oversize',new ArrayBuffer(524289))
assert(!saved.has('oversize'))
console.log('Cache OK')
