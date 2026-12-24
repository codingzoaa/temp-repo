const page="<!doctype html><html lang=ko><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'\"><title>Bitget Ledger · 코인 매매 분석</title>\n<style>\n*{box-sizing:border-box}body{margin:0;background:#0b1018;color:#eef3fc;font:15px/1.55 system-ui,sans-serif;font-variant-numeric:tabular-nums}main{max-width:1110px;margin:auto;padding:24px 5% 60px}header,.row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}header{border-bottom:1px solid #243041;padding-bottom:20px;font-size:20px}i{display:inline-block;background:#68ebca;color:#102322;border-radius:9px;padding:0 8px;margin-right:8px}h1{margin:32px 0 4px;letter-spacing:-1.4px}p,small,label,th{color:#9fadc2;font-size:13px}p{margin:4px 0 16px}section,article{background:#121b28;border:1px solid #253143;border-radius:16px;padding:20px;margin:14px 0}button,input,select,textarea{background:#1b293a;color:inherit;font:inherit;border:1px solid #324057;padding:10px 14px;border-radius:10px;max-width:100%}button,select{cursor:pointer}button:hover{border-color:#68ebca}.go{background:#68ebca;color:#062821;font-weight:750}textarea{width:100%;margin:10px 0;font-size:13px}summary{cursor:pointer;margin-top:12px;font-size:14px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}article{margin:0;min-width:0}strong{display:block;font-size:clamp(17px,2vw,25px);overflow-wrap:anywhere;margin-top:6px}.up,#tag{color:#68ebca}.down,#error{color:#ff8997}canvas{width:100%;height:195px;display:block}table{border-collapse:collapse;width:100%;white-space:nowrap;font-size:14px}td,th{padding:12px 9px;text-align:right;border-bottom:1px solid #253143}td:first-child,th:first-child{text-align:left}#error{white-space:pre-wrap}#tag{font-size:13px}h3{margin:0} @media(max-width:720px){.grid{grid-template-columns:1fr 1fr;gap:8px}article,section{padding:14px}button,input,select{font-size:14px;padding:10px}h1{font-size:26px}}\n.credentials{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:14px 0}.credentials input{display:block;width:100%}#status{color:#ffd58b;margin-top:8px;font-size:14px}</style><main><header><b><i>↗</i>Ledger</b><small>CRYPTO  /  매매 분석</small></header><h1>Bitget 매매 성과 <small>v1.3</small></h1>\n<p>비트겟 자동 수집 내역은 전용 D1에 저장됩니다. 직접 올린 CSV는 브라우저에서만 처리됩니다.</p>\n<section><div class=row><b id=accountTitle>내 매매일지</b><button id=sync class=go>지금 동기화</button></div><p id=status role=status>저장된 체결내역 조회 중…</p><details><summary>최근 동기화 기록</summary><pre style=\"white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px\" id=logs></pre></details><small>USDT · UTC 체결 시각 · 펀딩비 제외 · 최근 10,000건까지 표시</small></section><section><details><summary>CSV · 수동 분석</summary><br><div class=row><select id=mode><option value=spot>현물 · 스왑</option><option value=fut>선물 · 실현손익</option></select><select id=unit><option>USDT</option><option>USDC</option><option>USD</option><option>KRW</option><option>ETH</option></select><button onclick=\"sample()\">예시 보기</button><button class=go onclick=\"$('file').click()\">↑ CSV 불러오기</button><input hidden type=file id=file accept=\".csv,.tsv,.txt\"></div>\n<details id=detail><summary>표 붙여넣기 · CSV 양식</summary><p id=guide></p><textarea id=raw rows=6 placeholder=\"열 제목을 포함해 붙여넣으세요\"></textarea><div class=row><button onclick=\"download()\">양식 다운로드</button><button class=go onclick=\"run($('raw').value,'붙여넣기')\">계산하기</button></div></details></details><div role=alert id=error></div></section>\n<div class=row><span id=tag></span><button onclick=\"setup()\">초기화</button></div>\n<div id=output hidden><br><div class=grid id=stats></div><section><div class=row><h3>누적 순손익</h3><small id=range></small></div><canvas id=chart></canvas><small id=note></small></section>\n<section><div class=row><h3>거래 상세</h3><select id=filter></select></div><div style=\"overflow:auto;max-height:420px\"><table><thead id=head></thead><tbody id=rows></tbody></table></div></section></div>\n<p id=info></p></main><script>\nfunction parse(s){\ns=s.trim().replace(/\\r/g,'');let sep=s.split('\\n')[0].includes('\\t')?'\\t':',',a=[],row=[],q=false,v=''\nfor(let i=0;i<=s.length;i++){let c=s[i]??'\\n';if(c=='\"'){if(q&&s[i+1]=='\"'){v+='\"';i++}else q=!q}\nelse if(!q&&(c==sep||c=='\\n')){row.push(v.trim());v='';if(c=='\\n'){if(row.some(Boolean))a.push(row);row=[]}}else v+=c}\nif(q||a.length<2)throw new Safe('열 제목과 거래 행을 함께 입력하세요.')\nlet keys=a.shift().map(k=>k.toLowerCase().replace(/[\\s_()/-]/g,''))\nreturn a.map((r,i)=>{if(r.length!=keys.length)throw Error((i+2)+'행의 열 개수를 확인하세요.');return (...names)=>r[keys.findIndex(k=>names.includes(k))]??''})\n}\nconst $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:8}),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')\nfunction number(s){return s?Number(s.replaceAll(',','')):NaN}\n\nfunction plot(v){\nlet c=$('chart'),w=c.clientWidth,h=195;c.width=w*2;c.height=h*2;let g=c.getContext('2d');g.scale(2,2)\nlet lo=0,hi=0;for(let n of v){lo=Math.min(lo,n);hi=Math.max(hi,n)}\nlet y=n=>165-140*(n-lo)/(hi-lo||1),x=i=>8+(w-16)*i/(v.length-1)\ng.strokeStyle='#304054';g.fillStyle='#9fadc2';g.font='12px system-ui'\nfor(let n of new Set([lo,hi,0])){g.fillRect(0,y(n),w,.4);g.fillText(fmt(n),2,y(n)-6)}\ng.beginPath();v.forEach((n,i)=>g.lineTo(x(i),y(n)));g.lineWidth=2.5;g.strokeStyle=v.at(-1)>=0?'#68ebca':'#ff8997';g.stroke()\nlet grad=g.createLinearGradient(0,0,0,h);grad.addColorStop(0,g.strokeStyle+'44');grad.addColorStop(1,g.strokeStyle+'00');g.lineTo(w-8,185);g.lineTo(8,185);g.fillStyle=grad;g.fill()\n}\n\n\nlet trades=[],curve=[],fut=()=>$('mode').value=='fut',unit=()=>$('unit').value\nfunction setup(){\n$('output').hidden=true;$('tag').textContent='거래내역을 불러오세요';$('error').textContent='';$('raw').value=''\n$('guide').textContent='필수 열 순서 예시 · '+example().split('\\n')[0]+' / 날짜는 YYYY-MM-DD HH:mm:ss 형식, 같은 시각은 체결 순서로 입력하세요. 한 계좌와 한 결제 통화만 사용하세요.'\n$('info').textContent=(fut()?'거래소 실현손익은 수수료 차감 전 기준입니다. 펀딩비는 수취 시 양수, 지급 시 음수입니다.':'현물은 이동평균 원가에 매수 수수료를 포함합니다. 보유분 평가손익은 제외합니다. 스왑은 기준 통화로 환산한 매수·매도 행으로 입력하세요.')+' 수수료는 양수로 입력하며 생략한 비용은 0입니다. 승률은 손익이 0이 아닌 청산 체결 기준입니다.'\n}\nfunction example(){return fut()?'Date,Symbol,Realized PNL,Fee,Funding\\n2026-01-01,BTC,310,4,0\\n2026-01-02,ETH,-135,3,-1\\n2026-01-03,BTC,236,5,0':'Date,Symbol,Side,Quantity,Price,Fee\\n2026-01-01,BTC,BUY,0.2,90000,9\\n2026-01-02,BTC,SELL,0.05,94000,2\\n2026-01-03,BTC,SELL,0.03,88000,1\\n2026-01-04,BTC,SELL,0.04,96000,2\\n2026-01-05,BTC,SELL,0.03,93000,1\\n2026-01-06,BTC,SELL,0.05,98000,2'}\nfunction sample(){run(example(),'예시 데이터')}\nfunction download(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\\ufeff'+example()]));a.download='ledger-example.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}\nfunction calculate(data){\nlet book=new Map(),total=0,fees=0,peak=0,dd=0,w=0,l=0,points=[0],u=unit()\nlet list=parse(data).map((get,i)=>{\nlet d=get('date','dateutc','time','timeutc','createdtime','tradetime','filltime','filledtime','executiontime','거래시간','datetime','일시','거래일시','체결시간','날짜','timestamp'),t=Date.parse(d.replace(' ','T')),s=get('symbol','pair','tradingpair','futures','contract','거래쌍','asset','종목','코인','market','마켓').toUpperCase(),bad=msg=>{throw Error((i+2)+'행 · '+msg)}\nif(!Number.isFinite(t)||!s)bad('날짜 또는 종목을 확인하세요.')\nlet currency=get('currency','quote','통화').toUpperCase(),quote=s.match(/(?:USDT|USDC|USD|KRW)$/)?.[0]||s.match(/^(KRW|USDT)-/)?.[1]\nif((currency&&currency!=u)||(quote&&quote!=u&&s!=quote))bad('기준 통화를 확인하세요.')\nlet base=s.replace(/^(KRW|USDT)-/,'').replace(new RegExp('[/_-]?'+u+'$'),'')||s\nfunction amount(raw,token){let a=raw.toUpperCase().trim();if(a.endsWith(token))a=a.slice(0,-token.length).trim();return number(a)}\nlet fee=amount(get('fee','tradingfee','transactionfee','commission','수수료')||'0',u),fc=get('feeasset','feecoin','commissionasset','수수료통화').toUpperCase()\nif(!Number.isFinite(fee)||fee<0||(fee&&fc&&fc!=u))bad('수수료를 '+u+'로 환산해 입력하세요.')\nlet side=get('side','type','구분','거래구분','매매구분').toUpperCase(),q=amount(get('qty','quantity','size','execqty','filledquantity','filledamount','executed','amount','수량','체결수량'),base),price=amount(get('price','execprice','fillprice','averageprice','거래가격','가격','단가','체결가격','체결단가'),u)\nlet gross=amount(get('realizedpnl','execpnl','profit','realizedpl','realizedprofit','실현손익','pnl'),u),fund=amount(get('funding','fundingfee','펀딩비')||'0',u)\nif(fut()){if(!Number.isFinite(gross+fund))bad('실현손익과 펀딩비를 확인하세요.')}\nelse if(!(q>0&&price>0&&Number.isFinite(q*price))||!['BUY','SELL','매수','매도'].includes(side))bad('매수·매도, 수량, 가격을 확인하세요.')\nreturn {d,t,s,fee,q,price,side,gross,fund,bad}\n}).sort((a,b)=>a.t-b.t)\nfor(let r of list){\nlet {s,q,price,fee,side,gross,fund}=r,b=book.get(s)||{qty:0,cost:0},p=null,close=false\nfees+=fee\nif(fut()){p=gross-fee+fund;close=gross!=0}\nelse if(['BUY','매수'].includes(side)){b.qty+=q;b.cost+=q*price+fee;book.set(s,b)}\nelse{\nif(!b.qty||q>b.qty*(1+1e-12))r.bad(s+' 매수 내역이 부족합니다. 이전 매수부터 포함하세요.')\nlet cost=b.cost*(q/b.qty);p=q*price-fee-cost;close=true;b.cost-=cost;b.qty-=q;if(b.qty<q*1e-12)book.delete(s)\n}\nif(close){if(p>0)w++;if(p<0)l++}\ntotal+=p||0;peak=Math.max(peak,total);dd=Math.max(dd,peak-total);points.push(total);r.net=p;r.total=total\n}\nreturn {list,total,fees,dd,w,l,points,book}\n}\n\nfunction run(data,name){\n$('error').textContent='';$('output').hidden=true;$('tag').textContent='계산 대기'\ntry{\nlet {list,total,fees,dd,w,l,points,book}=calculate(data);trades=list;curve=points\n$('output').hidden=false;$('tag').textContent=name+' · '+list.length+'건 · '+unit()\n$('stats').innerHTML=[['실현 순손익',fmt(total)],['승률',w+l?(100*w/(w+l)).toFixed(1)+'%':'—'],['최대 낙폭 (금액)',fmt(dd)],['전체 수수료',fmt(fees)]].map(([k,v],i)=>'<article><small>'+k+'</small><strong class=\"'+(i?'':total<0?'down':'up')+'\">'+v+'</strong></article>').join('')\n$('range').textContent=list[0].d+' ~ '+list.at(-1).d\n$('note').textContent=w+'승 '+l+'패 · 체결 순서 기준'+(book.size?' · 보유 '+[...book].map(([s,b])=>s+' '+fmt(b.qty)+' (평단 '+fmt(b.cost/b.qty)+')').join(' / '):'')\n$('filter').innerHTML='<option value=\"\">전체 종목</option>'+[...new Set(list.map(x=>x.s))].map(s=>'<option>'+esc(s)+'</option>').join('')\nplot(points);table()\n}catch(e){$('error').textContent=e.message}}\nfunction table(){\n$('head').innerHTML='<tr>'+['일시','종목',...fut()?['실현손익','펀딩비']:['구분','수량','가격'],'수수료','순손익','전체 누적'].map(x=>'<th>'+x+'</th>').join('')+'</tr>'\n$('rows').innerHTML=trades.filter(r=>!$('filter').value||r.s==$('filter').value).reverse().map(r=>'<tr>'+[r.d,r.s,...fut()?[r.gross,r.fund]:[r.side,r.q,r.price],r.fee,r.net,r.total].map((v,i,a)=>'<td class=\"'+(i<a.length-2||!v?'':v>0?'up':'down')+'\">'+(v===null?'—':typeof v=='number'?fmt(v):esc(v))+'</td>').join('')+'</tr>').join('')\n}\n$('filter').onchange=table;$('unit').onchange=$('mode').onchange=setup\n$('file').onchange=async e=>{let f=e.target.files[0];if(!f)return;e.target.value='';let bytes=await f.arrayBuffer(),s=new TextDecoder().decode(bytes);if(s.includes('�'))s=new TextDecoder('euc-kr').decode(bytes);run(s,f.name)}\nwindow.onresize=()=>{if(!$('output').hidden)plot(curve)}\n\n\nlet busy=false,manual=false\nasync function refresh(force=false){\n if(busy)return\n busy=true;$('sync').disabled=true\n try{\n const r=await fetch(force?'/sync':'/history',{method:force?'POST':'GET',headers:{'X-Ledger':'1'},cache:'no-store'})\n if(r.headers.get('content-type')?.includes('json')!==true)throw new Safe('로그인 세션을 확인하고 새로고침하세요.')\n let x=await r.json()\n if(!r.ok)throw Error(x.error||'조회 실패')\n if(manual&&!force)return\n $('accountTitle').textContent='내 매매일지 · '+({uf:'통합 선물',us:'통합 현물',cf:'클래식 선물',cs:'클래식 현물'})[x.mode];manual=false;$('mode').value=x.mode.endsWith('f')?'fut':'spot';$('unit').value='USDT'\n setup()\n if(x.rows.length)run(['Date,Symbol,Side,Quantity,Price,Fee,Realized PNL',...x.rows].join('\\n'),'Bitget · '+({uf:'통합 선물',us:'통합 현물',cf:'클래식 선물',cs:'클래식 현물'})[x.mode])\n else $('tag').textContent=x.warning?'동기화 미완료 · 거래 건수 미확인':'저장된 체결이 없습니다.'\n const kst=t=>new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})\n $('logs').textContent=(x.events||[]).map(v=>kst(v.ts)+' KST · '+v.msg).join('\\n')||'기록 대기'\n $('status').textContent=(x.last?'수집 완료 기준 '+new Date(x.last).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST':'첫 동기화 대기')+(x.warning?' · '+x.warning:'')+(x.retry?.due>Date.now()?' · 연속 '+x.retry.failures+'회 실패 · '+kst(x.retry.due)+' KST 이후 재시도':'')+(x.more?' · 이전 내역은 표시 범위 밖입니다.':'')\n }catch(e){$('status').textContent=e.message+' · 기존 결과가 남아 있을 수 있습니다.'}\n finally{busy=false;$('sync').disabled=false}\n}\n$('sync').onclick=()=>refresh(true)\nfor(const k of ['file','raw','mode','unit'])$(k).addEventListener('input',()=>manual=true)\ndocument.querySelectorAll('button[onclick]').forEach(b=>b.addEventListener('click',()=>manual=true))\n$('mode').value='fut';setup();refresh();setInterval(()=>{if(!manual&&!document.hidden)refresh()},300000)\n</script></html>"
async function fills(mode,start,end,e){
 const uta=mode[0]=='u',f=mode[1]=='f'
 const path=uta?'/api/v3/trade/fills':f?'/api/v2/mix/order/fill-history':'/api/v2/spot/trade/fills'
 let p={endTime:end,startTime:start,limit:100}
 if(uta)p.category=f?'USDT-FUTURES':'SPOT';else if(f)p.productType='USDT-FUTURES'
 const map=new Map(),seen=new Set()
 while(true){
 let data=await query(path,p,e),batch=uta?data?.list:f?data?.fillList:data
 if(!Array.isArray(batch))throw new Safe('체결 응답 형식을 확인할 수 없습니다.')
 for(let r of batch){
 if(!r?.symbol)throw new Safe('체결 종목 누락')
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
 map.set(s+':'+id,[Date.parse(time),[time,s,r.side,q,price,fee,pnl].join(',')])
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
function bytes(s){return Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))}
function unpack(s){return JSON.parse(new TextDecoder().decode(bytes(s)))}
async function authorized(req,e){
 try{
 const parts=req.headers.get('Cf-Access-Jwt-Assertion').split('.')
 if(parts.length!==3)return false
 const [a,b,c]=parts,h=unpack(a),p=unpack(b),now=Date.now()/1000
 const domain=e.ACCESS_TEAM_DOMAIN.trim().toLowerCase()
 if(!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(domain)||!e.ACCESS_AUD||!e.OWNER_EMAIL)return false
 const issuer='https://'+domain
 if(h.alg!=='RS256'||!h.kid||p.iss!==issuer||![p.aud].flat().includes(e.ACCESS_AUD)||!Number.isFinite(p.exp)||p.exp<=now||p.nbf>now||!p.email||p.email.toLowerCase()!==e.OWNER_EMAIL.trim().toLowerCase())return false
 const cert=await fetch(issuer+'/cdn-cgi/access/certs',{redirect:'error',cf:{cacheTtl:600,cacheEverything:true}})
 if(!cert.ok)return false
 const jwk=(await cert.json()).keys.find(k=>k.kid===h.kid&&k.kty==='RSA')
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
 return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(c),enc.encode(a+'.'+b))
 }catch{return false}
}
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
 if(!e.DB||!e.BITGET_API_KEY||!e.BITGET_SECRET_KEY||!e.BITGET_PASSPHRASE||!['uf','cf','us','cs'].includes(e.BITGET_MODE))throw new Safe('D1 및 Bitget 설정을 확인하세요.')
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(e.BITGET_API_KEY)))
 return e.BITGET_MODE+':'+btoa(String.fromCharCode(...hash))
}
async function sync(e,scope,force,source='화면'){
 const label=force?'수동':source
 const db=e.DB,now=Date.now(),lock=now+240000
 await db.prepare('INSERT OR IGNORE INTO ledger_state(scope) VALUES (?)').bind(scope).run()
 const acquired=await db.prepare('UPDATE ledger_state SET lockUntil=? WHERE scope=? AND lockUntil<? AND last<? AND NOT EXISTS (SELECT 1 FROM ledger_retry WHERE scope=? AND due>?) RETURNING last').bind(lock,scope,now,now-(force?30000:240000),scope,now).first()
 if(!acquired)return
 let stage="기간 계산",result='',failure=null,failures=0
 try{
 failures=(await db.prepare('SELECT failures FROM ledger_retry WHERE scope=?').bind(scope).first())?.failures||0
 const end=now-5000,week=604800000
 let start=acquired.last?Math.max(acquired.last-600000,end-89*86400000):end-week+1000
 if(acquired.last&&acquired.last-600000<end-89*86400000)throw new Safe('장기 수집 공백 · 89일 이전 내역을 점검하세요.')
 for(let i=0;i<2&&start<end;i++){
 const stop=Math.min(end,start+week-1000)
 stage="비트겟 체결 처리"
 const entries=await fills(e.BITGET_MODE,start,stop,e)
 if(Date.now()>lock-10000)throw new Safe('동기화 시간 한도 · 다음 실행에서 이어받기')
 stage="D1 저장" 
 const batch=[]
 for(const [uid,[ts,line]] of entries){
 batch.push(db.prepare('INSERT OR REPLACE INTO ledger_fills(scope,uid,ts,line) VALUES(?,?,?,?)').bind(scope,uid,ts,line))
 if(batch.length===80)await db.batch(batch.splice(0))
 }
 if(batch.length)await db.batch(batch)
 await db.prepare('UPDATE ledger_state SET last=?,warning=? WHERE scope=? AND lockUntil=?').bind(stop,stop<end?'과거 데이터 보충 중':'',scope,lock).run()
 result='성공 · '+entries.size+'건 확인(중복 포함)'+(stop<end?' · 과거 내역 보충 중':'')
 failures=0
 start=stop+1
 }
 }catch(err){
 failure=err
 result=err instanceof Safe?err.message:stage+' 실패'
 }finally{
 const t=Date.now(),steps=[5,10,20,40,60]
 const due=failure?Math.max(t+steps[Math.min(failures,4)]*60000,Number.isSafeInteger(failure.until)?failure.until:0):0
 await db.batch([
 db.prepare('INSERT OR REPLACE INTO ledger_retry(scope,failures,due) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM ledger_state WHERE scope=? AND lockUntil=?)').bind(scope,failure?failures+1:0,due,scope,lock),
 db.prepare('INSERT INTO ledger_events(scope,ts,msg) VALUES(?,?,?)').bind(scope,t,label+' · '+result),
 db.prepare('DELETE FROM ledger_events WHERE scope=? AND rowid NOT IN (SELECT rowid FROM ledger_events WHERE scope=? ORDER BY ts DESC,rowid DESC LIMIT 40)').bind(scope,scope),
 db.prepare('UPDATE ledger_state SET warning=CASE WHEN ?=1 THEN ? ELSE warning END,lockUntil=0 WHERE scope=? AND lockUntil=?').bind(failure?1:0,result,scope,lock)])
 }
}
const headers={'Cache-Control':'private, no-store','X-Frame-Options':'DENY','Content-Security-Policy':"frame-ancestors 'none'; object-src 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'}
const json=(obj,status=200)=>Response.json(obj,{status,headers})
export default {
 async scheduled(event,e){
 const scope=await scopeOf(e);await init(e.DB);await sync(e,scope,false,'예약')
 },
 async fetch(req,e){
 if(!e.ACCESS_TEAM_DOMAIN||!e.ACCESS_AUD||!e.OWNER_EMAIL)return json({error:'Access 설정 대기 · Worker 설정에서 ACCESS_TEAM_DOMAIN, ACCESS_AUD, OWNER_EMAIL을 등록하세요.'},403)
 if(!await authorized(req,e))return json({error:'Cloudflare Access 인증이 필요합니다.'},403)
 const u=new URL(req.url)
 if(u.pathname==='/'&&req.method==='GET')return new Response(page,{headers:{...headers,'Content-Type':'text/html;charset=UTF-8'}})
 const force=u.pathname==='/sync'&&req.method==='POST'
 if(!force&&!(u.pathname==='/history'&&req.method==='GET'))return json({},404)
 if(req.headers.get('X-Ledger')!=='1'||(force&&req.headers.get('Origin')!==u.origin))return json({},403)
 try{
 const missing=['DB','BITGET_MODE','BITGET_API_KEY','BITGET_SECRET_KEY','BITGET_PASSPHRASE'].filter(k=>!e[k])
 if(missing.length)return json({error:'설정 대기 · '+missing.join(', ')},503)
 const scope=await scopeOf(e),db=e.DB
 await init(db)
 let state=await db.prepare('SELECT * FROM ledger_state WHERE scope=?').bind(scope).first()
 if(force||!state||Date.now()-state.last>300000){
 await sync(e,scope,force)
 state=await db.prepare('SELECT * FROM ledger_state WHERE scope=?').bind(scope).first()
 }
 const {results}=await db.prepare('SELECT line FROM ledger_fills WHERE scope=? ORDER BY ts DESC,length(uid) DESC,uid DESC LIMIT 10001').bind(scope).all()
 const retry=await db.prepare('SELECT due,failures FROM ledger_retry WHERE scope=?').bind(scope).first()
 const events=(await db.prepare('SELECT ts,msg FROM ledger_events WHERE scope=? ORDER BY ts DESC,rowid DESC LIMIT 40').bind(scope).all()).results
 return json({retry,events,last:state.last,mode:e.BITGET_MODE,warning:state.lockUntil>Date.now()?'동기화 중':state.warning,more:results.length>10000,rows:results.slice(0,10000).reverse().map(x=>x.line)})
 }catch(err){return json({error:err instanceof Safe?err.message:'D1 연결 및 설정을 확인하세요.'},503)}
 }
}

