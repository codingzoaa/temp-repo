const enc=new TextEncoder()
class Safe extends Error{}
async function init(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS ledger_fills (scope TEXT,uid TEXT,ts INTEGER,line TEXT,PRIMARY KEY(scope,uid))').run()
 await db.batch([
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
export default {async fetch(req,e){
 try{
 if(req.method!=='POST'||new URL(req.url).pathname!=='/v1'||!await permitted(req,e))return json({},403)
 if(Number(req.headers.get('content-length'))>1000000)return json({},413)
 const body=await req.json(),db=e.DB,scope=await scopeOf(e),now=Date.now()
 if(body.scope!==scope)return json({},409)
 await init(db)
 if(body.op==='begin'){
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
 return json({ok:true})
 }catch{return json({},500)}
}}

