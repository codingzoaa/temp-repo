// Aggregate by service and minute. No request headers, identities or account data.
let bucket=-1,hits=0
async function limited(req,e,service){
 const minute=Math.floor(Date.now()/60000)
 if(bucket!==minute){bucket=minute;hits=0}
 if(++hits>240)return true
 if(e.RATE_LIMITER){
 const {success}=await e.RATE_LIMITER.limit({key:service+':'+(req.headers.get('CF-Connecting-IP')||'unknown')})
 return !success
 }
 return false
}
async function audit(e,service,event){
 const db=e.DB,ts=Date.now(),slot=Math.floor(ts/60000)
 await db.prepare('CREATE TABLE IF NOT EXISTS ledger_audit(service TEXT,event TEXT,slot INTEGER,ts INTEGER,n INTEGER,PRIMARY KEY(service,event,slot))').run()
 const row=await db.prepare('INSERT INTO ledger_audit VALUES(?,?,?,?,1) ON CONFLICT(service,event,slot) DO UPDATE SET n=n+1,ts=excluded.ts RETURNING n').bind(service,event,slot,ts).first()
 if(row.n===1)await db.prepare('DELETE FROM ledger_audit WHERE slot<?').bind(slot-10080).run()
 if(row.n===5&&event==='deny'&&e.TELEGRAM_BOT_TOKEN&&e.TELEGRAM_CHAT_ID){
 let sent=false
 try{
 const r=await fetch('https://api.telegram.org/bot'+e.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:e.TELEGRAM_CHAT_ID,text:'매매일지 보안 알림 · '+(service==='viewer'?'조회':'수집')+' 서버 인증 거부가 같은 분에 5회 발생했습니다.'}),signal:AbortSignal.timeout(4000)})
 sent=r.ok&&(await r.json()).ok===true
 }catch{}
 await audit(e,service,sent?'sent':'failed')
 }
 return row.n
}
function record(e,ctx,service,event){
 const task=audit(e,service,event).catch(()=>console.warn('Security event unavailable'))
 if(ctx?.waitUntil)ctx.waitUntil(task)
 else return task
}
const enc=new TextEncoder()
class Safe extends Error{}
async function init(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS ledger_fills (scope TEXT,uid TEXT,ts INTEGER,line TEXT,PRIMARY KEY(scope,uid))').run()

 await db.prepare('CREATE TABLE IF NOT EXISTS ledger_funding(scope TEXT,id TEXT,ts INTEGER,symbol TEXT,kind TEXT,amount TEXT,PRIMARY KEY(scope,id))').run()
 await db.batch([
 db.prepare('CREATE INDEX IF NOT EXISTS funding_time ON ledger_funding(scope,ts)'),
 db.prepare("CREATE TABLE IF NOT EXISTS funding_sync(scope TEXT PRIMARY KEY,first INTEGER,last INTEGER,warning TEXT DEFAULT '')"),
 db.prepare('CREATE TABLE IF NOT EXISTS ledger_retry(scope TEXT PRIMARY KEY,failures INTEGER,due INTEGER)'),
 db.prepare('CREATE TABLE IF NOT EXISTS ledger_events(scope TEXT,ts INTEGER,msg TEXT)'),
 db.prepare('CREATE INDEX IF NOT EXISTS ledger_time ON ledger_fills(scope,ts)'),
 db.prepare('CREATE TABLE IF NOT EXISTS ledger_state(scope TEXT PRIMARY KEY,last INTEGER DEFAULT 0,lockUntil INTEGER DEFAULT 0,warning TEXT DEFAULT \'\')')
 ])
}
async function scopeOf(e){
 if(!e.DB||!e.BITGET_API_KEY||e.BITGET_MODE!=='uf')throw new Safe('D1 및 Bitget 설정을 확인하세요.')
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(e.BITGET_API_KEY)))
 return e.BITGET_MODE+':'+btoa(String.fromCharCode(...hash))
}
const headers={'Cache-Control':'private, no-store','X-Frame-Options':'DENY','Content-Security-Policy':"frame-ancestors 'none'; object-src 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'}
const json=(obj,status=200)=>Response.json(obj,{status,headers})
async function digest(s){return new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)))}
async function permitted(req,e){
 if(!e.INGEST_TOKEN||e.INGEST_TOKEN.length<40||!['linux','actions'].includes(e.SOURCE))return false
 const a=await digest('Bearer '+e.INGEST_TOKEN),b=await digest(req.headers.get('authorization')||'')
 let diff=0;for(let i=0;i<32;i++)diff|=a[i]^b[i]
 return !diff&&req.headers.get('x-source')===e.SOURCE
}
export default {async fetch(req,e,ctx){
 try{
 if(req.method!=='POST'||new URL(req.url).pathname!=='/v1')return json({},403)
 if(!await permitted(req,e)){
 if(await limited(req,e,'ingest'))return json({},429)
 await record(e,ctx,'ingest','deny');return json({},403)}
 if(await audit(e,'ingest','request')>60){await record(e,ctx,'ingest','limit');return json({},429)}
 if(Number(req.headers.get('content-length'))>1000000)return json({},413)
 const reader=req.body?.getReader()
 if(!reader)return json({},400)
 const decoder=new TextDecoder()
 let total=0,raw=''
 for(;;){
 const {value,done}=await reader.read()
 if(done)break
 total+=value.byteLength
 if(total>1000000){await reader.cancel();return json({},413)}
 raw+=decoder.decode(value,{stream:true})
 }
 let body
 try{body=JSON.parse(raw+decoder.decode())}catch{return json({},400)}
 const db=e.DB,scope=await scopeOf(e),now=Date.now()
 if(body.scope!==scope)return json({},409)
 await init(db)

 async function windowFor(until){
 const prev=await db.prepare('SELECT first,last FROM funding_sync WHERE scope=?').bind(scope).first()
 const earliest=(await db.prepare('SELECT MIN(ts) AS t FROM ledger_fills WHERE scope=?').bind(scope).first()).t
 const floor=until-89*86400000
 const first=Math.max(floor,earliest??(until-604799000))
 const from=Math.max(first,(prev?.last||first)-3600000)
 return {first:prev?.last>=floor?prev.first:first,from,to:Math.min(until,from+7*86400000-1),until}
 }
 if(body.op==='funding'){
 const last=(await db.prepare('SELECT last FROM ledger_state WHERE scope=?').bind(scope).first())?.last
 if(!last||last!==body.until)return json({},409)
 const w=await windowFor(last)
 if(body.from!==w.from||body.to!==w.to)return json({},409)
 const warn=body.warning||''
 if(warn&&!/^(HTTP \d{3}|BITGET \d{5,6}|FORMAT|NETWORK|LIMIT)$/.test(warn))return json({},400)
 const batch=[]
 if(!warn){
 if(!Array.isArray(body.items)||body.items.length>3600)return json({},400)
 for(const {id,ts,symbol,kind,amount} of body.items){
 if(typeof id!=='string'||!/^[\w-]{1,100}$/.test(id)||!Number.isSafeInteger(ts)||ts<w.from||ts>w.to||!(/^[A-Z0-9_]{1,40}USDT$/).test(symbol)||!['CONTRACT_MAIN_SETTLE_FEE_USER_IN','CONTRACT_MAIN_SETTLE_FEE_USER_OUT','FIXED_SETTLE_FEE_USER_IN','FIXED_SETTLE_FEE_USER_OUT'].includes(kind)||!Number.isFinite(amount)||amount!== (kind.endsWith('_IN')?1:-1)*Math.abs(amount))return json({},400)
 batch.push(db.prepare('INSERT OR IGNORE INTO ledger_funding(scope,id,ts,symbol,kind,amount) VALUES(?,?,?,?,?,?)').bind(scope,id,ts,symbol,kind,String(amount)))
 }
 for(let i=0;i<batch.length;i+=75)await db.batch(batch.slice(i,i+75))
 }
 if(warn)await db.prepare('INSERT INTO funding_sync(scope,first,last,warning) VALUES(?,?,0,?) ON CONFLICT(scope) DO UPDATE SET warning=excluded.warning').bind(scope,w.first,warn).run()
 else await db.prepare("INSERT OR REPLACE INTO funding_sync(scope,first,last,warning) VALUES(?,?,?,'')").bind(scope,w.first,w.to).run()
 return json({ok:true})
 }
 if(body.op==='begin'){
 await record(e,ctx,'ingest','begin')

 await db.prepare('INSERT OR IGNORE INTO ledger_state(scope) VALUES(?)').bind(scope).run()
 const lock=now+240000
 const row=await db.prepare('UPDATE ledger_state SET lockUntil=? WHERE scope=? AND lockUntil<? AND last<? AND NOT EXISTS (SELECT 1 FROM ledger_retry WHERE scope=? AND due>?) RETURNING last').bind(lock,scope,now,now-180000,scope,now).first()
 if(!row)return json({skip:true})
 const end=now-10000,start=row.last?row.last-600000:end-604799000
 return json({lock,start,end:Math.min(end,start+604799000)})
 }
 const {lock,rows}=body
 const state=await db.prepare('SELECT last,lockUntil FROM ledger_state WHERE scope=?').bind(scope).first()
 if(!state||state.lockUntil!==lock||lock<=now+5000)return json({},409)
 const endAt=lock-250000,start=state.last?state.last-600000:endAt-604799000,end=Math.min(endAt,start+604799000)
 const failed=body.op==='fail'
 if(!failed&&(body.op!=='commit'||!Array.isArray(rows)||rows.length>3600))return json({},400)
 let msg=e.SOURCE+' · ',failures=0,due=0
 if(failed){
 const prev=await db.prepare('SELECT failures FROM ledger_retry WHERE scope=?').bind(scope).first()
 failures=(prev?.failures||0)+1
 due=now+[5,10,20,40,60][Math.min(4,failures-1)]*60000
 msg+=/^(HTTP [0-9]{3}|FORMAT|NETWORK|HISTORY|TIMEOUT)$/.test(String(body.reason))?String(body.reason):'ERROR'
 }else{
 const batch=[]
 for(const [uid,[ts,line,kind='']] of rows){
 if(!['','open','close'].includes(kind))return json({},400)
 const [date,s,side,q,price,fee,pnl,...extra]=line.split(',')
 if(!Number.isSafeInteger(ts)||ts<start||ts>end||new Date(ts).toISOString()!==date||extra.length||!(/^[A-Z0-9_]{1,40}USDT$/).test(s)||!uid.startsWith(s+':')||!/^[A-Z0-9_]+:[a-zA-Z0-9_-]{1,90}$/.test(uid)||!['buy','sell'].includes(side)||![q,price,fee,pnl].every(n=>n&&Number.isFinite(+n)&&String(+n)===n)||+q<=0||+price<=0||+fee<0)return json({},400)
 batch.push(db.prepare('INSERT OR IGNORE INTO ledger_fills(scope,uid,ts,line) VALUES(?,?,?,?)').bind(scope,uid,ts,kind?line+','+kind:line))
 }
 for(let i=0;i<batch.length;i+=75)await db.batch(batch.slice(i,i+75))
 msg+=rows.length+'건 확인 · '+(end<endAt?'과거 자료 보충 중':'완료')
 }
 const warning=failed||end<endAt?msg:''
 await db.batch([
 db.prepare('INSERT INTO ledger_events(scope,ts,msg) VALUES(?,?,?)').bind(scope,now,msg),
 db.prepare('DELETE FROM ledger_events WHERE scope=? AND rowid NOT IN (SELECT rowid FROM ledger_events WHERE scope=? ORDER BY ts DESC,rowid DESC LIMIT 40)').bind(scope,scope),
 db.prepare('INSERT OR REPLACE INTO ledger_retry(scope,failures,due) VALUES(?,?,?)').bind(scope,failures,due),
 db.prepare('UPDATE ledger_state SET last=?,lockUntil=0,warning=? WHERE scope=? AND lockUntil=?').bind(failed?state.last:end,warning,scope,lock)])
 return json({ok:true,window:failed?null:await windowFor(end)})
 }catch{return json({},500)}
}}


