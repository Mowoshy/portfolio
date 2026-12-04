import { createHmac } from 'node:crypto'
export const runtime = 'nodejs'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isId = value => typeof value === 'string' && uuid.test(value)
const fail = (error,status) => Response.json({error},{status})

export async function POST(request) {
  const origin = request.headers.get('origin')
  if(origin && origin !== new URL(request.url).origin) return fail('Invalid request origin.',403)
  let data
  try {
    const raw=await request.text()
    if(raw.length>8192)return fail('Request too large.',413)
    data=JSON.parse(raw)
  } catch {return fail('Invalid request.',400)}
  if(!data || !isId(data.token))return fail('Invalid visitor.',400)

  const base=process.env.SUPABASE_URL
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY
  if(!base || !key) {
    if(data.action==='catch')return Response.json({fish:null})
    return fail('The shared river is not connected yet.',503)
  }
  const digest=value=>createHmac('sha256',key).update(value).digest('hex')
  const visitor=digest('visitor:'+data.token.toLowerCase())
  const address=request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim()
  const network=digest(address?'network:'+address:'local:'+visitor)
  let rpc, args

  if(data.action==='release'){
    const {pixels,note}=data
    if(!Array.isArray(pixels)||pixels.length!==256||!pixels.some(Boolean)||
      !pixels.every(v=>Number.isInteger(v)&&v>=0&&v<=9)||typeof note!=='string'||
      note.length>140||note.includes('\u0000'))return fail('Check your drawing and note.',400)
    rpc='release_river_fish'
    args={visitor,network,drawing:pixels,message:note.trim()}
  }else if(data.action==='catch'){
    const seen=Array.isArray(data.seen)?data.seen.slice(0,100).filter(isId):[]
    rpc='catch_river_fish'
    args={visitor,seen}
  }else if(data.action==='report'&&isId(data.id)){
    rpc='report_river_fish'
    args={visitor,network,fish_id:data.id}
  }else return fail('Invalid river action.',400)

  try{
    const res=await fetch(new URL('/rest/v1/rpc/'+rpc,base),{
      method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify(args),cache:'no-store',signal:AbortSignal.timeout(6500)
    })
    if(!res.ok)return fail('The river is unavailable right now. Try again shortly.',502)
    const result=await res.json()
    if(result?.limited)return fail('Give the river a minute before trying again.',429)
    if(data.action==='catch')return Response.json({fish:result})
    if(result?.missing)return fail('This catch is no longer available.',404)
    return Response.json({ok:true})
  }catch{return fail('The river is unavailable right now. Try again shortly.',502)}
}
