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
let variant=null,failed=false,deny=false,bad=false;const ts=Date.now()-20000
global.fetch=async(url,opts)=>{
if(url.includes('cloudflareaccess.com'))return Response.json({keys:[key]})
if(url.includes('.workers.dev'))return ingest.fetch(new Request(url,opts),e)
if(failed)return Response.json({code:'403'},{status:403})
if(url.includes('financial-records')){
 if(deny)return Response.json({code:'40014'})
 const p=new URL(url).searchParams
 assert.equal(p.has('type'),false)
 const first=!p.get('cursor')
 const rec=['CONTRACT_MAIN_SETTLE_FEE_USER_IN','CONTRACT_MAIN_SETTLE_FEE_USER_OUT','MARGIN_SETTLE_FEE_USER_IN','MARGIN_SETTLE_FEE_USER_OUT'].map((type,i)=>({type:type.toLowerCase(),coin:'usdt',symbol:'btc-usdt',id:i,ts:String(ts),amount:bad?'':type.endsWith('_IN')?'1.2e0':'-2'}))
 if(variant==='missingEnd')return Response.json({code:'00000',data:first?{list:rec,cursor:'last'}:{cursor:''}})
 if(variant==='nullEnd')return Response.json({code:'00000',data:{list:first?rec:null,cursor:first?'last':''}})
 if(variant==='nullFirst'||(variant==='fallback'&&p.has('coin')))return Response.json({code:'00000',data:{list:null,cursor:''}})
 if(variant==='fallback')return Response.json({code:'00000',data:{list:rec}})
 if(variant==='noList')return Response.json({code:'00000',data:{}})
 if(variant==='full')return Response.json({code:'00000',data:{list:first?Array(100).fill(rec[0]):null,cursor:first?'more':''}})
 if(variant==='empty')return Response.json({code:'00000',data:{list:[]}})
 if(variant==='overlap')return Response.json({code:'00000',data:{list:[]}})
 if(variant==='legacy')for(const r of rec)r.type=r.type.replace(/^margin_/,'fixed_')
 else if(variant)rec[2].type=variant==='missing'?null:'OTHER_SETTLE_FEE_USER_IN'
 return Response.json({code:'00000',data:{list:first?[{type:'RWA_FIXED_SETTLE_FEE_USER_IN'},{type:'ORDER_DEALT_IN'},rec[0],rec[0],rec[1]]:rec.slice(2),cursor:first?'2':''}})
}
const row={symbol:'BTCUSDT',tradeSide:'close',execId:'2',createdTime:String(Date.now()-30000),side:'buy',execQty:'1',execPrice:'100',feeDetail:[{feeCoin:'USDT',fee:'1'}],execPnl:'5.00'}
if(variant==='nullFill')return Response.json({code:'00000',data:{list:null}})
if(variant==='overlap'){
 const q=new URL(url).searchParams
 if(+q.get('endTime')-q.get('startTime')<86400000)return Response.json({code:'00000',data:{list:null}})
 return Response.json({code:'00000',data:{list:[{...row,execId:'old',createdTime:String(Date.now()-86400000)},row]}})
}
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
assert(db.prepare('SELECT line FROM ledger_fills').get().line.endsWith(',close'))
const history=async()=> (await (await ask('/history',jwt)).json())
const fees=(await history()).funding
assert.equal(fees.length,4)
assert.equal(fees.find(x=>x.kind==='FIXED_SETTLE_FEE_USER_IN').amount,'1.2')
assert.equal(fees.find(x=>x.kind==='FIXED_SETTLE_FEE_USER_OUT').amount,'-2')
variant='legacy'
db.exec('UPDATE ledger_state SET last=last-500000')
assert.match(await collect(e),/4건 확인/)
assert.equal((await history()).funding.length,4)
variant=null
assert.equal((await history()).sync.warning,'')
deny=true;db.exec('UPDATE ledger_state SET last=last-500000')
assert.match(await collect(e),/BITGET 40014/)
assert.equal((await history()).funding.length,4)
assert.equal((await history()).sync.warning,'BITGET 40014')
assert.equal((await history()).retry.failures,0)
deny=false;bad=true
const anchor=(await history()).sync.last
db.exec('UPDATE ledger_state SET last=last-500000')
assert.match(await collect(e),/FORMAT · AMOUNT/)
assert.equal((await history()).sync.last,anchor)
assert.equal((await history()).funding.length,4)
bad=false
for(const name of ['missing','unknown']){
 variant=name
 db.exec('UPDATE ledger_state SET last=last-500000')
 assert.match(await collect(e),new RegExp('FORMAT · TYPE_'+name.toUpperCase()))
 assert.equal((await history()).sync.last,anchor)
 assert.equal((await history()).funding.length,4)
}
for(const [name,code] of [['nullFirst','FIRST_NULL'],['full','NEXT_NULL'],['noList','FIRST_MISSING']]){
 variant=name
 db.exec('UPDATE ledger_state SET last=last-500000')
 assert.match(await collect(e),new RegExp('LIST_'+code))
 assert.equal((await history()).sync.last,anchor)
}
for(const name of ['nullEnd','missingEnd','fallback','empty']){
 variant=name
 db.exec('UPDATE ledger_state SET last=last-500000')
 assert.match(await collect(e),name==='empty'?/0건 확인/:/4건 확인/)
 assert.equal((await history()).funding.length,4)
 assert.equal((await history()).sync.warning,'')
}
const html=await (await ask('/',jwt)).text()
assert.equal((await ask('/legacy',jwt)).status,200)
const els={},document={getElementById(id){return els[id]??={value:id==='period'?'0':'',setAttribute(){}}}}
const sample=[-1,11,-5,-3,9].map((n,i)=>new Date(Date.UTC(2026,11,24,15,i)).toISOString()+',BTCUSDT,buy,1,100,1,'+(n+1)+(i===0?'':',close'))
const api=new Function('document','setInterval','fetch','localStorage',html.split('<script>')[2].split('</script>')[0]+';return {stats,curve,parseLine,dir,refresh,fundRow}')(
 document,()=>{},async()=>({ok:true,json:async()=>({mode:'uf',rows:sample,funding:fees})}),{getItem:()=>null})
await new Promise(r=>setTimeout(r,5))
assert.match(els.state.textContent,/9건/)
const a=sample.map(api.parseLine),s=api.stats(a),c=api.curve(a,90)
assert.equal(a[0].day,'2026-12-25')
assert.deepEqual([s.net,s.w,s.l,s.current,s.max,s.rate,s.ev],[11,2,2,0,2,50,3])
assert.deepEqual([c.dd,c.percent,c.top,c.bottom,c.recover],[8,8,2,4,5])
assert.equal(api.curve(a,0).percent,null)
assert.deepEqual(['one','hedge',''].map(m=>api.dir(a[1],m)),['숏','롱','미분류'])
assert.equal(api.stats([]).rate,null)
assert.match(els.trades.innerHTML,/BTCUSDT/)
assert.match(els.fk.innerHTML,/-1.6/)
assert.match(els.kpis.innerHTML,/9.4/)
const mixed=a.concat(fees.map(api.fundRow))
assert.equal(api.stats(mixed).net,9.4)
assert.equal(api.stats(mixed).n,4)
assert.equal(api.curve(mixed,90).values.at(-1),99.4)
variant='overlap'
db.exec('UPDATE ledger_state SET last=last-500000')
assert.match(await collect(e),/0건 확인/)
assert.equal((await history()).rows.length,1)
variant='nullFill'
db.exec('UPDATE ledger_state SET last=last-500000')
const before=await history()
await assert.rejects(collect(e))
assert.equal((await history()).last,before.last)
assert.equal((await history()).sync.last,before.sync.last)
for(const route of ['/','/legacy']){
 const response=await ask(route,jwt)
 const csp=response.headers.get('content-security-policy')
 assert.match(csp,/script-src-attr 'none'/)
 assert(!csp.split(';').find(x=>x.trim().startsWith('script-src ')).includes('unsafe-inline'))
 const body=await response.text()
 assert(!/ onclick=/.test(body))
 const scripts=[...body.matchAll(/<script>([\s\S]*?)<\/script>/g)]
 assert.equal(scripts.length,2)
 for(const [,script] of scripts){
  new Function(script)
  const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(script))).toString('base64')
  assert(csp.includes("'sha256-"+hash+"'"))
 }
 const elements={},get=id=>elements[id]??={setAttribute(){}}
 let tick,now=0,shown,tab={}
 const doc={getElementById:get,querySelector:get,body:{replaceChildren(n){shown=n}},addEventListener(){}}
 new Function('document','window','localStorage','addEventListener','setInterval','Date',scripts[0][1])(doc,{fetch:async()=>new Response()}, {getItem:()=>null,setItem(){}},(k,fn)=>tab[k]=fn,fn=>tick=fn,{now:()=>now})
 get('mask').onclick();assert.equal(get('main').hidden,true)
 get('mask').onclick();assert.equal(get('main').hidden,false)
 now=599999;tick();assert.equal(shown,undefined)
 now=600000;tick();assert.equal(shown,get('locked'))
}
assert((await history()).audit.some(x=>x.event==='open'))
const orig=global.fetch
const opts={...e,TELEGRAM_BOT_TOKEN:'fake',TELEGRAM_CHAT_ID:'fake'}
const alerts=[]
global.fetch=async(url,o)=>{assert.equal(url,'https://api.telegram.org/botfake/sendMessage');alerts.push(JSON.parse(o.body));return Response.json({ok:true})}
const post=(secret='')=>ingest.fetch(new Request('https://example.com/v1',{method:'POST',headers:{authorization:'Bearer '+secret,'x-source':e.SOURCE},body:'{}'}),opts)
const realNow=Date.now,minuteStart=Math.floor(realNow()/60000)*60000
Date.now=()=>minuteStart
db.exec('DELETE FROM ledger_audit')
for(let i=0;i<7;i++)assert.equal((await post('wrong')).status,403)
assert.equal(alerts.length,1)
assert(!JSON.stringify(alerts).includes(e.BITGET_API_KEY))
for(let i=0;i<60;i++)assert.equal((await post(e.INGEST_TOKEN)).status,409)
assert.equal((await post(e.INGEST_TOKEN)).status,429)
global.fetch=orig
Date.now=realNow

const request=async()=> (await ask('/sync',jwt,'POST')).json()
assert.equal((await request()).status,'setup')
assert.equal((await ask('/sync','','POST')).status,403)
e.GH_DISPATCH_TOKEN='mock-token'
db.exec('UPDATE ledger_retry SET due=0; UPDATE ledger_state SET last=0,lockUntil=0')
let sent=0
global.fetch=async(url,o)=>{
 if(url.includes('cloudflareaccess.com'))return orig(url,o)
 if(url.endsWith('/runs/987654'))return Response.json({status:'queued',conclusion:null})
 assert.equal(o.headers['X-GitHub-Api-Version'],'2026-03-10')
 assert.equal(url,'https://api.github.com/repos/codingzoaa/temp-repo/actions/workflows/bitget-uta.yml/dispatches')
 assert.deepEqual(JSON.parse(o.body),{ref:'main'})
 assert.equal(o.headers.Authorization,'Bearer mock-token')
 sent++;return Response.json({workflow_run_id:987654})
}
assert.equal((await request()).run,'987654')
assert.equal((await (await ask('/sync-status',jwt)).json()).status,'queued')
assert.equal((await ask('/sync-status','')).status,403)
assert.equal((await request()).status,'pending')
assert.equal(sent,1)
db.prepare('UPDATE ledger_state SET last=?').run(Date.now())
assert.equal((await request()).status,'wait')
db.prepare('UPDATE ledger_state SET lockUntil=?').run(Date.now()+10000)
assert.equal((await request()).status,'busy')
global.fetch=orig
console.log('PASS')





