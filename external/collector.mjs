async function fills(mode,start,end,e){
 const uta=mode[0]=='u',f=mode[1]=='f'
 const path=uta?'/api/v3/trade/fills':f?'/api/v2/mix/order/fill-history':'/api/v2/spot/trade/fills'
 let p={endTime:end,startTime:start,limit:100}
 if(uta)p.category=f?'USDT-FUTURES':'SPOT';else if(f)p.productType='USDT-FUTURES'
 const map=new Map(),seen=new Set()
 while(true){
 let data=await query(path,p,e),batch=uta?(Array.isArray(data)?data:data?.list):f?data?.fillList:data
 // Some empty incremental windows return no list. Require a real list from
 // an overlapping query before advancing the checkpoint. Keep the original bounds.
 if(uta&&!Array.isArray(batch)&&!p.cursor){
 p.startTime=Math.max(Date.now()-89*86400000,Math.min(start-3600000,end-7*86400000))
 data=await query(path,p,e)
 batch=Array.isArray(data)?data:data?.list
 }
 if(uta&&!Array.isArray(batch))throw new Safe(data==null?'체결 응답 데이터 누락':data.list===null?'체결 목록 null':data.list===undefined?'체결 목록 필드 누락':'체결 목록 형식 오류')
 if(uta&&Array.isArray(data)&&batch.length>=100)throw new Safe('체결 페이지 정보 누락')
 if(!Array.isArray(batch))throw new Safe('체결 응답 형식을 확인할 수 없습니다.')
 for(let r of batch){
 if(uta){
 const ts=Number(r?.createdTime)
 if(!Number.isSafeInteger(ts)||ts<p.startTime||ts>end)throw new Safe('체결 시각 오류')
 if(ts<start)continue
 }
 if(typeof r?.symbol!=='string'||!r.symbol)throw new Safe('체결 종목 누락')
 let s=r.symbol.toUpperCase();if(!s.endsWith('USDT'))continue
 if(!/^[A-Z0-9_]+$/.test(s))throw new Safe('지원하지 않는 종목 형식입니다.')
 let price=Number(uta?r.execPrice:f?r.price:r.priceAvg),q=Number(uta?r.execQty:f?r.baseVolume:r.size),fee=0
 r.side=String(r.side).toLowerCase()
 let details=r.feeDetail
 if(typeof details==='string'){try{details=JSON.parse(details)}catch{throw new Safe('수수료 응답 해석 실패')}}
 for(let item of Array.isArray(details)?details:[details]){
 const raw=uta?item?.fee:item?.totalFee
 let v=raw==null||raw===''?NaN:Math.abs(Number(raw))
 if(item)item.feeCoin=String(item.feeCoin).toUpperCase()
 if(!Number.isFinite(v))throw new Safe('수수료 정보가 없습니다.')
 if(!v)continue
 if(item.feeCoin==='USDT')fee+=v
 else if(!f&&item.feeCoin===s.slice(0,-4)){q+=r.side==='buy'?-v:v;fee+=price*v}
 else throw new Safe((String(item.feeCoin).toUpperCase()==='BGB'?'BGB':'다른 통화의')+' 수수료를 USDT로 환산한 CSV가 필요합니다.')
 }
 if(!Number.isFinite(new Date(Number(uta?r.createdTime:r.cTime)).getTime()))throw new Safe('체결 시각 오류')
 let id=uta?r.execId:r.tradeId,time=new Date(Number(uta?r.createdTime:r.cTime)).toISOString()
 let pnl=f?(uta?r.execPnl:r.profit):''
 if(uta&&f&&r.tradeSide==='open'&&(pnl==null||pnl===''))pnl=0
 if(!id||f&&(pnl==null||pnl===''||!Number.isFinite(+pnl)))throw new Safe('체결 ID 또는 실현손익이 누락됐습니다.')
 if(!['buy','sell'].includes(r.side)||!Number.isFinite(price*q+fee)||q<=0||price<=0)throw new Safe('체결 방향·수량·가격 형식 오류')
 map.set(s+':'+id,[Date.parse(time),[time,s,r.side,q,price,fee,pnl].join(','),['open','close'].includes(r.tradeSide)?r.tradeSide:''])
 }
 if(batch.length<100||(uta&&!data.cursor))break
 let cursor=uta?data.cursor:f?data.endId:batch.at(-1).tradeId
 if(!cursor||seen.has(cursor))throw new Safe('페이지가 중복되어 조회를 중단했습니다.')
 seen.add(cursor);p[uta?'cursor':'idLessThan']=cursor
 if(seen.size>35)throw new Safe('체결이 많아 동기화 한도를 초과했습니다.');await new Promise(done=>setTimeout(done,1100))
 }
 return map
}

const enc=new TextEncoder()
class Safe extends Error{}
function hint(o){
 const t=String(o?.msg||o?.message||o?.error||'').toLowerCase()
 for(const [pattern,label] of [[/region|country|jurisdiction|geographic/,'지역 제한'],[/whitelist|white list|allowlist/,'허용 목록'],[/rate limit|too many/,'빈도 제한'],[/ip blocked|blocked ip|ip banned/,'IP 차단'],[/signature|passphrase/,'인증']]){
 if(pattern.test(t))return ' · '+label+' 문구'
 }
 return ''
}
async function query(path,p,e){
 const target=path+'?'+new URLSearchParams(Object.entries(p).sort(([a],[b])=>a<b?-1:1))
 if(![e.BITGET_API_KEY,e.BITGET_PASSPHRASE].every(v=>/^[\x20-\x7e]+$/.test(v)&&v===v.trim()))throw new Safe('API Key 또는 Passphrase의 공백·헤더 문자 확인')
 const key=await crypto.subtle.importKey('raw',enc.encode(e.BITGET_SECRET_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign'])
 const stamp=String(Date.now())
 const sig=await crypto.subtle.sign('HMAC',key,enc.encode(stamp+'GET'+target))
 let r
 try{r=await fetch('https://api.bitget.com'+target,{headers:{'Content-Type':'application/json','Accept':'application/json','locale':'en-US','ACCESS-KEY':e.BITGET_API_KEY,'ACCESS-PASSPHRASE':e.BITGET_PASSPHRASE,'ACCESS-SIGN':btoa(String.fromCharCode(...new Uint8Array(sig))),'ACCESS-TIMESTAMP':stamp},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)})}
 catch(err){
 let label=['TimeoutError','AbortError'].includes(err.name)?'응답 시간 초과':'연결 실패'
 let check='실패'
 try{check='HTTP '+(await fetch('https://api.bitget.com/api/v2/public/time',{redirect:'error',signal:AbortSignal.timeout(6000)})).status}catch{}
 throw new Safe('체결 '+label+' · 공개 시각 '+check)
 }
 const o=await r.json().catch(()=>null)
 if(!r.ok||o?.code!=='00000'){
 const code=/^\d{5,6}$/.test(String(o?.code))?String(o.code):''
 const type=o?'JSON':(r.headers.get('content-type')||'').includes('text/html')?'HTML':'기타'
 let msg='체결 조회 HTTP '+r.status+' ('+type+')'
 if(code)msg+=' · Bitget '+code+(code==='40038'?' · API 키의 IP 허용 목록 확인':'')
 if(!code&&r.status===403){
 try{
 const check=await fetch('https://api.bitget.com/api/v2/public/time',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000)})
 const pub=await check.json().catch(()=>null);msg+=hint(pub);const ok=check.ok&&pub?.code==='00000'
 msg+=' · 공개 시각 '+(ok?'정상':'HTTP '+check.status)+(ok?' · 체결 요청만 거부됨':check.status===403?' · 공개 요청도 거부됨':'')
 }catch{msg+=' · 공개 시각 조회 실패'}
 }
 const id=r.headers.get('cf-ray')||r.headers.get('x-request-id')||''
 const err=new Safe(msg+hint(o)+(/^[a-z0-9_-]{6,80}$/i.test(id)?' · 요청 ID '+id:''))
 const after=r.headers.get('retry-after')
 if(after)err.until=Number.isFinite(+after)?Date.now()+Number(after)*1000:Date.parse(after)
 throw err
 }
 return o.data
}

class FundingFormat extends Safe{
 constructor(field){super('FORMAT');this.field=field}
}
const fundingKinds=['CONTRACT_MAIN_SETTLE_FEE_USER_IN','CONTRACT_MAIN_SETTLE_FEE_USER_OUT','FIXED_SETTLE_FEE_USER_IN','FIXED_SETTLE_FEE_USER_OUT']
const upper=v=>typeof v==='string'?v.trim().toUpperCase():''
async function getFunding(w,e){
 // Retry the whole window without the optional coin filter. Never combine
 // cursors across different queries or advance on an ambiguous first page.
 try{return await fundingPages(w,e,true)}
 catch(err){
 if(!(err instanceof FundingFormat)||!err.field.startsWith('LIST_'))throw err
 return fundingPages(w,e,false)
 }
}
async function fundingPages(w,e,byCoin){
 const records=new Map(),seen=new Set()
 let cursor='',previous=0
 for(;;){
 const params={category:'USDT-FUTURES',...(byCoin?{coin:'USDT'}:{}),startTime:w.from,endTime:w.to,limit:100,...(cursor?{cursor}:{})}
 const request=()=>query('/api/v3/account/financial-records',params,e)
 let data=await request()
 const terminal=d=>d&&typeof d==='object'&&!Array.isArray(d)&&d.list==null&&[null,undefined,'','0',0].includes(d.cursor)&&Object.keys(d).every(k=>k==='list'||k==='cursor')
 if(cursor&&previous>0&&previous<100&&terminal(data)){
 // Confirm the null sentinel after a non-full page before accepting EOF.
 await new Promise(resolve=>setTimeout(resolve,150))
 data=await request()
 if(terminal(data))break
 }
 const list=Array.isArray(data)?data:data?.list
 if(!Array.isArray(list)){
 const shape=data==null?'DATA_NULL':data.list===null?'NULL':data.list===undefined?'MISSING':'INVALID'
 throw new FundingFormat('LIST_'+(cursor?'NEXT_':'FIRST_')+shape)
 }
 previous=list.length
 for(const r of list){
 // UTA financial records use MARGIN_ for isolated settlements.
 // Preserve the FIXED_ storage convention used by deployed D1 and viewer.
 const rawKind=upper(r?.type)
 if(!rawKind)throw new FundingFormat(r?.type==null?'TYPE_MISSING':'TYPE_INVALID')
 const kind=rawKind==='MARGIN_SETTLE_FEE_USER_IN'||rawKind==='MARGIN_SETTLE_FEE_USER_OUT'
   ?rawKind.replace(/^MARGIN_/,'FIXED_'):rawKind
 if(!fundingKinds.includes(kind)){
 if(kind.includes('SETTLE_FEE_USER')&&!kind.startsWith('RWA_'))throw new FundingFormat('TYPE_UNKNOWN')
 continue
 }
 if(!byCoin&&upper(r.coin)&&upper(r.coin)!=='USDT')continue
 if(upper(r.coin)!=='USDT')throw new FundingFormat('COIN')
 const id=Number.isSafeInteger(r.id)?String(r.id):r.id
 if(typeof id!=='string'||!/^[\w-]{1,100}$/.test(id))throw new FundingFormat('ID')
 const ts=Number(r.ts)
 if(!Number.isSafeInteger(ts)||ts<=0)throw new FundingFormat('TIME')
 if(ts<w.from||ts>w.to)throw new FundingFormat('WINDOW')
 const symbol=upper(r.symbol).replace(/_UMCBL$/,'').replace(/[-/]USDT$/,'USDT')
 if(!/^[A-Z0-9_]{1,40}USDT$/.test(symbol))throw new FundingFormat('SYMBOL')
 const raw=String(r.amount??'').trim()
 if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)||!Number.isFinite(+raw))throw new FundingFormat('AMOUNT')
 const amount=(kind.endsWith('_IN')?1:-1)*Math.abs(+raw)
 const prev=records.get(id)
 if(prev&&(prev.ts!==ts||prev.amount!==amount||prev.symbol!==symbol||prev.kind!==kind))throw new FundingFormat('DUPLICATE')
 records.set(id,{ts,symbol,id,kind,amount})
 }
 if(records.size>3600||seen.size>100)throw new Safe('LIMIT')
 if(!list.length)break
 if(!data.cursor||data.cursor==='0'){
 if(Array.isArray(data)&&list.length>=100)throw new FundingFormat('PAGE')
 break
 }
 if(typeof data.cursor!=='string'&&!Number.isSafeInteger(data.cursor))throw new FundingFormat('CURSOR')
 cursor=String(data.cursor)
 if(seen.has(cursor))throw new FundingFormat('CURSOR')
 seen.add(cursor)
 await new Promise(resolve=>setTimeout(resolve,75))
 }
 return [...records.values()]
}
export async function collect(e){
 const source=e.SOURCE
 if(!['linux','actions'].includes(source)||!e.BITGET_API_KEY||!e.BITGET_SECRET_KEY||!e.BITGET_PASSPHRASE||!e.INGEST_TOKEN||e.INGEST_TOKEN.length<40)throw Error()
 const target='https://bitget-ledger-ingest.kby0991.workers.dev/v1'
 const scope='uf:'+Buffer.from(await crypto.subtle.digest('SHA-256',enc.encode(e.BITGET_API_KEY))).toString('base64')
 async function send(data){
 const r=await fetch(target,{method:'POST',redirect:'error',headers:{authorization:'Bearer '+e.INGEST_TOKEN,'x-source':source,'Content-Type':'application/json'},body:JSON.stringify({scope,...data}),signal:AbortSignal.timeout(45000)})
 if(!r.ok){console.error('D1 intake HTTP',r.status);throw Error()}
 return r.json()
 }
 const {skip,lock,start,end}=await send({op:'begin'})
 if(skip)return '조회 건너뜀 · 다른 수집이 진행 중이거나 다음 조회 대기 중'
 let rows
 try{
 if(start<Date.now()-89*86400000)throw new Safe('HISTORY')
 rows=Array.from(await fills('uf',start,end,e))
 for(const entry of rows){const v=entry[1][1].split(',');v[6]=String(+v[6]);entry[1][1]=v.join(',')}
 }catch(err){
 const reason=err.message.match(/HTTP [0-9]{3}/)?.[0]||(err.message==='HISTORY'?'HISTORY':err instanceof Safe?'FORMAT':'NETWORK')
 await send({op:'fail',lock,reason})
 const detail=reason==='FORMAT'?err.message:''
 const summary='체결 조회 실패 · '+reason+(detail?' · '+detail:'')+' · 펀딩비 조회 전 중단'
 console.error(summary)
 if(process.env.GITHUB_STEP_SUMMARY)await (await import('node:fs/promises')).appendFile(process.env.GITHUB_STEP_SUMMARY,summary+'\n')
 throw Error()
 }

 const result=await send({op:'commit',rows,lock})
 if(!result.ok)throw Error()
 const w=result.window
 if(!w)return '체결 저장 완료 · 펀딩비 수집 서버 업데이트 대기'
 let items=[],warning='',detail=''
 try{items=await getFunding(w,e)}catch(err){
 if(err instanceof FundingFormat)detail=' · '+err.field
 const m=err.message||''
 warning=m.match(/Bitget (\d{5,6})/)?.[0]?.toUpperCase()||m.match(/HTTP \d{3}/)?.[0]||(['FORMAT','LIMIT'].includes(m)?m:'NETWORK')
 }
 if(!(await send({op:'funding',...w,items,warning})).ok)throw Error()
 return '체결 저장 완료 · 펀딩비 '+(warning?'조회 실패 '+warning+detail:items.length+'건 확인'+(w.to<w.until?' · 이전 정산 보충 중':' · 완료'))
}
if(process.argv[1]&&import.meta.url===(await import('node:url')).pathToFileURL(process.argv[1]).href){
 try{const summary=await collect(process.env);console.log(summary);if(process.env.GITHUB_STEP_SUMMARY)await (await import('node:fs/promises')).appendFile(process.env.GITHUB_STEP_SUMMARY,summary+'\n')}catch{console.error('Collection incomplete');process.exitCode=1}
}



