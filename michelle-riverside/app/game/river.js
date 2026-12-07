import {frame,animate} from './scene.js'
const el = id => document.getElementById(id)
const colors=['#151f29','#fff3d8','#ee827b','#e8a84d','#f0d16e','#77a86d','#44a7a1','#5086bf','#a486bb']
const names=['Ink','Cream','Coral','Orange','Yellow','Green','Teal','Blue','Purple']
const dialog=el('editor'), grid=el('grid'), ctx=grid.getContext('2d')
let pixels=Array(256).fill(0), history=[], brush=4, cursor=0, stroke=null, current=null
const seen=new Set()
const token=localStorage.getItem('river-visitor') || crypto.randomUUID()
localStorage.setItem('river-visitor',token)
function paint(canvas,data){
  const c=canvas.getContext('2d')
  c.clearRect(0,0,16,16)
  data.forEach((v,i)=>{if(v){c.fillStyle=colors[v-1];c.fillRect(i%16,i>>4,1,1)}})
}
// Pointer moves can arrive hundreds of times a second; repaint the grid at most once per frame
let queued=0
function later(){if(!queued)queued=requestAnimationFrame(()=>{queued=0;redraw()})}
function redraw(){
  pixels.forEach((v,i)=>{
    ctx.fillStyle=v?colors[v-1]:((i+(i>>4))%2?'#e1e7da':'#f7f8ef')
    ctx.fillRect((i%16)*16,(i>>4)*16,16,16)
  })
  if(document.activeElement===grid&&!stroke){
    ctx.strokeStyle='#326aa0';ctx.lineWidth=2
    ctx.strokeRect((cursor%16)*16+1,(cursor>>4)*16+1,14,14)
  }
  paint(el('preview'),pixels)
  el('undo').disabled=!history.length
}
function select(value){
  brush=value
  for(const cell of el('palette').children)cell.setAttribute('aria-pressed',Number(cell.value)===value)
  el('erase').setAttribute('aria-pressed',value===0)
}
colors.forEach((color,i)=>{
  const btn=document.createElement('button')
  btn.type='button';btn.className='swatch';btn.style.background=color;btn.value=i+1
  btn.title=names[i];btn.setAttribute('aria-label',names[i])
  btn.onclick=()=>select(i+1)
  el('palette').append(btn)
})
select(brush)
const checkpoint=()=>{history.push(pixels.slice());if(history.length>40)history.shift()}
el('erase').onclick=()=>select(0)
el('undo').onclick=()=>{if(history.length){pixels=history.pop();redraw()}}
el('clear').onclick=()=>{if(pixels.some(Boolean)){checkpoint();pixels.fill(0);redraw()}}
function point(e){
  const r=grid.getBoundingClientRect()
  const cell=value=>Math.max(0,Math.min(15,Math.floor(value*16)))
  return [cell((e.clientX-r.left)/r.width),cell((e.clientY-r.top)/r.height)]
}
function draw(e){
  const [x,y]=point(e), [oldX,oldY]=stroke.point
  if(x===oldX&&y===oldY&&pixels[y*16+x]===brush)return
  const steps=Math.max(1,Math.abs(x-oldX),Math.abs(y-oldY))
  for(let i=0;i<=steps;i++){
    const a=Math.round(oldX+(x-oldX)*i/steps), b=Math.round(oldY+(y-oldY)*i/steps)
    pixels[b*16+a]=brush
  }
  stroke.point=[x,y];cursor=y*16+x;later()
}
grid.onpointerdown=e=>{
  if(stroke||e.button!==0)return
  grid.focus();grid.setPointerCapture(e.pointerId);checkpoint()
  stroke={id:e.pointerId,point:point(e)};draw(e)
}
grid.onpointermove=e=>{if(stroke?.id===e.pointerId)draw(e)}
grid.onlostpointercapture=e=>{if(stroke?.id===e.pointerId){stroke=null;redraw()}}
grid.onfocus=grid.onblur=redraw
grid.onkeydown=e=>{
  const offsets={ArrowLeft:-1,ArrowRight:1,ArrowUp:-16,ArrowDown:16}
  if(e.key===' '){e.preventDefault();checkpoint();pixels[cursor]=brush;redraw()}
  else if(e.key in offsets){e.preventDefault();cursor=Math.max(0,Math.min(255,cursor+offsets[e.key]));redraw()}
}
el('draw').onclick=()=>{dialog.showModal();redraw()}
el('close').onclick=()=>dialog.close()
async function request(action,data={}){
  const response=await fetch('/api/river',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token,...data})})
  const result=await response.json()
  if(!response.ok)throw Error(result.error)
  return result
}
let busy=false
async function fish(){
  if(busy)return
  busy=true
  el('catch').hidden=true
  el('status').textContent='Waiting for a bite…'
  el('cat').setAttribute('aria-disabled','true')
  try{
    const lookup=request('catch',{seen:[...seen].slice(-100)}).then(result=>({result}),error=>({error}))
    await animate(1900,t=>frame(Math.min(1,t*5,(1-t)*5),t>.22&&t<.78?(t*7)%1:0))
    const {result,error}=await lookup
    if(error)throw error
    current=result.fish
    if(!current){el('status').textContent='No bites this time. Try again?';return}
    seen.add(current.id)
    paint(el('caught-fish'),current.pixels)
    el('caught-note').textContent=current.note||''
    el('catch').hidden=false
    el('report').disabled=false
    el('status').textContent='You caught a fish!'
  }catch(error){
    el('status').textContent=error.message||'Could not fish right now.'
  }finally{
    busy=false
    el('cat').removeAttribute('aria-disabled')
  }
}
el('cat').onclick=fish
el('release').onclick=async()=>{
  const status=el('editor-status')
  if(!pixels.some(Boolean)){status.textContent='Draw a fish before releasing it.';return}
  el('release').disabled=true
  status.textContent='Releasing…'
  try{
    await request('release',{pixels,note:el('note').value})
    dialog.close();pixels.fill(0);history=[];el('note').value='';status.textContent=''
    el('status').textContent='Your fish is in the river for another visitor to catch.'
    if(!busy){busy=true;await animate(550,t=>frame(0,0,t));busy=false}
  }catch(error){status.textContent=error.message||'Could not release your fish.'}
  finally{el('release').disabled=false}
}
el('report').onclick=async()=>{
  const caught=current
  el('report').disabled=true
  try{await request('report',{id:caught.id});if(caught===current){el('catch').hidden=true;el('status').textContent='Thanks for reporting this catch.'}}
  catch(error){if(caught===current){el('status').textContent=error.message;el('report').disabled=false}}
}
frame()

