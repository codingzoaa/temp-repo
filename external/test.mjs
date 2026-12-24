import worker from './viewer.mjs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
let db=new DatabaseSync(':memory:')
const DB={prepare(sql){let s=db.prepare(sql),params=[];return {bind(...p){params=p;return this},run(){return s.run(...params)},first(){return s.get(...params)},all(){return {results:s.all(...params)}}}},batch(a){return a.map(x=>x.run())}}
const e={DB,OWNER_EMAIL:'me@example.com',ACCESS_AUD:'aud',ACCESS_TEAM_DOMAIN:'mock.cloudflareaccess.com',BITGET_MODE:'uf',BITGET_API_KEY:'mock1',BITGET_SECRET_KEY:'mock2',BITGET_PASSPHRASE:'mock3'}
const kp=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
let key=await crypto.subtle.exportKey('jwk',kp.publicKey);key.kid='test'
let token=async(email=e.OWNER_EMAIL,exp=Date.now()/1000+60)=>{
let msg=[{alg:'RS256',kid:'test'},{iss:'https://'+e.ACCESS_TEAM_DOMAIN,aud:['aud'],exp,email}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')
return msg+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',kp.privateKey,Buffer.from(msg))).toString('base64url')}
let calls=0
import ingest from './ingest.mjs'
import {collect} from './collector.mjs'
e.INGEST_TOKEN='x'.repeat(48);e.SOURCE='linux'
let failed=false
global.fetch=async(url,opts)=>{
if(url.includes('cloudflareaccess.com'))return Response.json({keys:[key]})
if(url.includes('.workers.dev'))return ingest.fetch(new Request(url,opts),e)
if(failed)return Response.json({code:'403'},{status:403})
const row={symbol:'BTCUSDT',execId:'2',createdTime:String(Date.now()-30000),side:'buy',execQty:'1',execPrice:'100',feeDetail:[{feeCoin:'USDT',fee:'1'}],execPnl:'5.00'}
return Response.json({code:'00000',data:{list:[row,row]}})
}
const origin='https://example.workers.dev'
let ask=(path,jwt='',method='GET',o=origin)=>worker.fetch(new Request(origin+path,{method,headers:{'cf-access-jwt-assertion':jwt,'X-Ledger':'1',origin:o}}),e)
for(let jwt of ['',await token('other@example.com'),await token(undefined,1),'abc.def.ghi'])assert.equal((await ask('/history',jwt)).status,403)
assert.equal(calls,0)
let jwt=await token()
assert.equal((await ask('/sync',jwt,'POST','https://wrong.example')).status,404)
await collect(e)
assert.equal((await (await ask('/history',jwt)).json()).rows.length,1)
await assert.rejects(collect({...e,SOURCE:'actions'}))
await assert.rejects(collect({...e,INGEST_TOKEN:'z'.repeat(48)}))
db.exec('UPDATE ledger_state SET last=last-500000')
let last=db.prepare('SELECT last FROM ledger_state').get().last
failed=true;await assert.rejects(collect(e))
assert.equal(db.prepare('SELECT last FROM ledger_state').get().last,last)
db.exec('UPDATE ledger_retry SET due=0')
failed=false;e.SOURCE='actions';await collect(e)
assert.equal(db.prepare('SELECT count(*) n FROM ledger_fills').get().n,1)
assert(db.prepare('SELECT last FROM ledger_state').get().last>last)
console.log('PASS')
