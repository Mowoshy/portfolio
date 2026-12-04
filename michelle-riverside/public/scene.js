const canvas = document.querySelector('#land')
const background = canvas.getContext('2d')
const foreground = document.querySelector('#motion').getContext('2d')
const fill = (ctx, color, x,y,w,h) => {ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
let seed = 3542
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function banks(y){
  const left = Math.round(104-y*1.51+Math.sin(y/13)*8+Math.max(0,y-89)*3.7)
  const right = Math.round(168-y*1.04+Math.max(0,y-81)*2.9)
  return [left,right]
}
for(let y=0;y<128;y++){
  const [left,right]=banks(y)
  for(let x=0;x<144;x++){
    const edge=Math.min(x-left,right-x)
    const noise=random()
    const patch=Math.sin(x/8)+Math.cos(y/9)+Math.sin((x+y)/9)
    const color=edge< -5 ?
      (noise<.1?'#a2ad5d':noise>.93?'#456b46':patch>0?'#80964f':'#63894d') :
      edge<0?(edge<-2?'#806048':'#a68a64'):
      edge<3?'#9fc5da':edge<7?'#69a8cc':
      (patch>1?'#538fbb':patch< -1?'#3e76a7':'#4783b4')
    fill(background,color,x,y,1,1)
  }
}
for(let n=0;n<235;n++){
  const y=Math.floor(random()*128), x=Math.floor(random()*144)
  const [l,r]=banks(y)
  if(x>l+6&&x<r-8)fill(background,random()<.25?'#a0c9dc':'#639fc7',x,y,2+Math.floor(random()*5),1)
  if(x<l-7||x>r+5){
    fill(background,'#426d45',x,y,1,3)
    fill(background,random()<.22?'#efd798':'#aabb62',x-1,y,3,1)
  }
}
function rock(x,y,s){
  for(const [color,a,b,w,h] of [
    ['#424d4b',1,2,12,7],['#424d4b',3,0,8,10],['#78827c',2,3,10,5],
    ['#a6afa2',4,1,6,3],['#929d92',3,4,7,2],['#5a6961',5,7,7,2]
  ]) fill(background,color,x+a*s,y+b*s,w*s,h*s)
}
rock(16,35,2);rock(8,105,2);rock(38,115,1);rock(124,93,1);rock(74,25,1)
function pixelLine(ctx,color,x,y,x2,y2){
  const steps=Math.ceil(Math.max(Math.abs(x2-x),Math.abs(y2-y)))
  for(let i=0;i<=steps;i++){
    const t=steps?i/steps:0
    fill(ctx,color,Math.round(x+(x2-x)*t),Math.round(y+(y2-y)*t),1,1)
  }
}
function cat(){
  const c=foreground
  for(const [color,x,y,w,h] of [
    ['#526938',92,84,42,5],['#171b22',109,63,20,22],['#171b22',101,73,26,13],
    ['#171b22',124,78,10,7],['#171b22',132,72,5,10],['#171b22',134,69,5,5],
    ['#262c34',133,73,2,6],['#343c45',113,66,11,13],['#232933',109,75,11,8],
    ['#161a21',98,53,24,16],['#161a21',100,49,20,22],['#161a21',99,45,5,11],
    ['#161a21',101,47,5,8],['#161a21',115,46,5,11],['#161a21',113,49,6,6],
    ['#55515c',101,48,2,5],['#55515c',116,49,2,5],['#343b45',102,54,16,3],
    ['#f0cf75',102,59,3,2],['#f0cf75',112,59,3,2],['#ac7b7b',106,63,3,1],
    ['#252b34',103,65,11,3],['#171b22',96,68,10,6],['#414751',97,70,6,2],
    ['#414751',102,82,9,2],['#252b34',119,83,8,2]
  ]) fill(c,color,x,y,w,h)
}
export function frame(depth=0,ripple=0,splash=0){
  const c=foreground
  c.clearRect(0,0,144,128)
  const tipX=Math.round(67-9*depth),tipY=Math.round(36+12*depth)
  const bob=Math.round(tipY+10+24*depth)
  pixelLine(c,'#3c2b23',100,71,tipX,tipY)
  pixelLine(c,'#bd9467',98,69,tipX,tipY-1)
  pixelLine(c,'#d6dece',tipX,tipY,tipX,bob)
  if(ripple){
    const w=4+Math.round(ripple*12)
    fill(c,'#b1d6df',tipX-w,bob+3,5,1)
    fill(c,'#b1d6df',tipX+w-4,bob+3,5,1)
    fill(c,'#a0c9dc',tipX-w+4,bob+5,w*2-8,1)
  }
  fill(c,'#24333f',tipX-2,bob,5,4)
  fill(c,'#e27e68',tipX-1,bob,3,2)
  fill(c,'#f4e0c4',tipX-1,bob+2,3,1)
  if(splash){
    const spread=Math.round(17*splash)
    fill(c,'#d4eced',59-spread,91-spread,2,2)
    fill(c,'#d4eced',63+spread,88-spread,2,3)
    fill(c,'#a0c9dc',53-spread,94,16+2*spread,1)
  }
  cat()
}
export function animate(duration, paint){
  return new Promise(resolve=>{
    const start=performance.now()
    function tick(now){
      const t=Math.min((now-start)/duration,1)
      paint(t)
      if(t<1)requestAnimationFrame(tick)
      else {frame();resolve()}
    }
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){frame();resolve()}
    else requestAnimationFrame(tick)
  })
}

// Keep the fish below the rod and bobber, so casting never interrupts them.
const fishLayer = document.createElement('canvas')
fishLayer.width = canvas.width
fishLayer.height = canvas.height
fishLayer.setAttribute('aria-hidden', 'true')
canvas.after(fishLayer)
const water = fishLayer.getContext('2d')
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
const swimmers = [
  {period: 25000, offset: .22, lane: .37, direction: 1, colors: ['#30618c','#67a9b6','#9ac5c9']},
  {period: 31000, offset: .36, lane: .68, direction: -1, colors: ['#3b658c','#80b4bc','#b2d3d3']},
  {period: 28000, offset: .75, lane: .46, direction: 1, colors: ['#345784','#689ab5','#a0c5d2']},
]
const fishPixels = [
  '  11      ',
  '  1231  1 ',
  ' 12222111 ',
  '124322211 ',
  ' 12222111 ',
  '  1111  1 ',
]
function swim(now) {
  water.clearRect(0,0,fishLayer.width,fishLayer.height)
  for (const fish of swimmers) {
    const phase = (now / fish.period + fish.offset) % 1
    const y = Math.round((fish.direction === 1 ? phase : 1-phase) * 144 - 8)
    const [left,right] = banks(y)
    const x = Math.round(left + (right-left) * fish.lane + 3*Math.sin(phase*16))
    const facing = fish.direction === 1 ? (y < 71 ? -1 : 1) : (y < 71 ? 1 : -1)
    const wag = motionPreference.matches ? 0 : Math.round(Math.sin(now/95 + fish.offset*10))
    fishPixels.forEach((row,dy)=>{
      for(let dx=0;dx<row.length;dx++){
        const tone = Number(row[dx])
        if(!tone)continue
        const px = x + (dx-4) * -facing
        const py = y + dy - 3 + (dx>=7 ? wag : 0)
        const [bankLeft,bankRight] = banks(py)
        if(px<=bankLeft+3 || px>=bankRight-3)continue
        fill(water,tone===4?'#294a70':fish.colors[tone-1],px,py,1,1)
      }
    })
  }
}
let swimFrame, lastSwim = -Infinity
function swimLoop(now) {
  if(now-lastSwim >= 48){swim(now);lastSwim=now}
  swimFrame=requestAnimationFrame(swimLoop)
}
function syncSwimming(){
  cancelAnimationFrame(swimFrame)
  if(document.hidden)return
  if(motionPreference.matches)swim(0)
  else swimLoop(performance.now())
}
motionPreference.addEventListener('change',syncSwimming)
document.addEventListener('visibilitychange',syncSwimming)
syncSwimming()

