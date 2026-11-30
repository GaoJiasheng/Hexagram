import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn, execSync } from 'node:child_process'
const ROOT='/Users/gavin/work/hexagram'
const books=JSON.parse(fs.readFileSync(ROOT+'/src/data/books/index.json','utf8'))
const B=ROOT+'/scripts/.cache/desk-art/books/'; const CJ=ROOT+'/scripts/authored/desk-art/guanshu-covers.json'
const STYLE=`A two-colour woodblock print designed as a book cover, in the manner of modern Chinese woodcut posters: bold carved shapes, visible knife marks, solid flat areas of ONE colour ({ACCENT}) and ink black printed on warm cream paper, slight misregistration and paper grain, no gradients, no watercolour washes, no fine detail. One large simple motif fills the lower two thirds: {MOTIF}. The top third is plain empty cream paper.`
const CLOSE=`No text, letters, numerals, characters, seals, signatures, labels or frames anywhere; no human faces (people, if any, only as small plain silhouettes seen from behind or far away). Flat, straight-on composition filling the frame edge to edge; no perspective tricks, no drop shadows, no photographed-object look. Do not imitate Japanese ukiyo-e: no Hokusai-style wave, no Mount Fuji cone, no cherry-blossom clichés.`
const REQ=`The MOTIF: one or two English sentences naming the single most central CONCRETE object or simple scene of this book (one artefact, building, animal/plant, or landscape), recognisable at a glance and strong as a silhouette. No abstract diagrams, no heap of small things, not the book itself (unless the book is about books), no portrait of the author or any identifiable real person, no logos, flags or emblems. For heavy subjects (war, disaster, disease, death) choose a restrained object, no blood or corpses. Era and region follow the book (a book on modern life may show a modern object).`
export function colorName(hex){const r=parseInt(hex.slice(1,3),16)/255,g=parseInt(hex.slice(3,5),16)/255,b=parseInt(hex.slice(5,7),16)/255
 const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,d=mx-mn; let h=0
 if(d){ if(mx===r)h=((g-b)/d)%6; else if(mx===g)h=(b-r)/d+2; else h=(r-g)/d+4; h=(h*60+360)%360}
 const s=d===0?0:d/(1-Math.abs(2*l-1))
 let hue; if(s<0.12)hue='grey'; else if(h<15||h>=345)hue='red'; else if(h<40)hue='orange-brown'; else if(h<65)hue='ochre yellow'; else if(h<95)hue='olive green'; else if(h<165)hue='green'; else if(h<200)hue='teal'; else if(h<255)hue='blue'; else if(h<290)hue='violet'; else hue='crimson-magenta'
 const tone=l<0.3?'dark':l>0.62?'light':'muted'; return `a ${tone} ${hue} (${hex})`}
const spec=fs.existsSync(CJ)?JSON.parse(fs.readFileSync(CJ,'utf8')):{_note:'站主 2026-12-01 定:观书封面用套色木刻(试样 B)。',_date:'2026-12-01',_style:STYLE,_closing:CLOSE,_motifRequirement:REQ,books:{}}
const save=()=>fs.writeFileSync(CJ,JSON.stringify(spec,null,1))
const redo=process.argv.includes('--redo')
const extra=(()=>{const i=process.argv.indexOf('--extra');return i>0?JSON.parse(fs.readFileSync(process.argv[i+1],'utf8')):{}})()
const only=(()=>{const i=process.argv.indexOf('--only');return i>0?process.argv[i+1].split(','):null})()
// pre-existing two
for(const [k,s] of [['yule-zhisi','yule'],['kexue-geming-de-jiegou','kexue']]){const d=B+k;if(!fs.existsSync(d+'/cover-b.png')){fs.copyFileSync(ROOT+`/scripts/.cache/desk-art/cover-styles/B-${s}-1.png`,d+'/cover-b.png');spec.books[k]={motif:'(试样 B1 沿用)',accent:books.find(b=>b.slug===k).accent,status:'reused'}}}
save()
const jobs=books.filter(b=>only?only.includes(b.slug):(redo?false:!fs.existsSync(B+b.slug+'/cover-b.png')))
let stop='',fails=0,done=0
function run(b){return new Promise(res=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gb-'))
 const acc=colorName(b.accent)
 const mat=`Title: ${b.title}\nSubtitle: ${b.subtitle||''}\nAuthor: ${b.author}\nTags: ${(b.tags||[]).join(', ')}\nOne line: ${b.oneLine}\nChapters:\n${b.chapters.map(c=>`- ${c.title}`).join('\n')}`
 const ins=`You will make ONE book-cover illustration in two steps.\n\nSTEP 1. Read this book's material, think of the book's MOTIF, and write the complete final image prompt into prompt.txt in the current directory; also write the motif alone (one line, English) into motif.txt.\n\nBOOK MATERIAL:\n${mat}\n\nThe prompt.txt must be exactly this style sentence, with {ACCENT} replaced by "${acc}" and {MOTIF} replaced by your motif, followed by the closing sentence:\n\nSTYLE SENTENCE: ${STYLE}\n\nCLOSING SENTENCE: ${CLOSE}\n\nRequirements for the motif you write: ${REQ}${extra[b.slug]?'\n\n'+extra[b.slug]:''}\n\nSTEP 2. Use your image generation tool to create exactly ONE image from prompt.txt, portrait 2:3, 1024x1536, and save it in the current directory as out.png. Do not read any other files, do not search the web. When finished, print only the absolute path of out.png.`
 const p=spawn('codex',['exec','--skip-git-repo-check','-C',tmp,'-s','workspace-write',ins],{stdio:['ignore','pipe','pipe']})
 let log='';p.stdout.on('data',d=>log+=d);p.stderr.on('data',d=>log+=d)
 let seen='',since=0
 const w=setInterval(()=>{try{const st=fs.statSync(path.join(tmp,'out.png'));if(st.size<100000)return;const s=`${st.size}:${st.mtimeMs}`;if(s!==seen){seen=s;since=Date.now()}else if(Date.now()-since>25000){clearInterval(w);p.kill('SIGTERM')}}catch{}},3000)
 const t=setTimeout(()=>p.kill('SIGKILL'),12*60*1000)
 p.on('close',()=>{clearTimeout(t);clearInterval(w);const fp=path.join(tmp,'out.png')
  if(fs.existsSync(fp)){const D=B+b.slug;fs.copyFileSync(fp,D+'/cover-b.png')
   let pr='',mo='';try{pr=fs.readFileSync(tmp+'/prompt.txt','utf8');fs.writeFileSync(D+'/cover-b.prompt.txt',pr)}catch{}
   try{mo=fs.readFileSync(tmp+'/motif.txt','utf8').trim()}catch{}
   spec.books[b.slug]={motif:mo,accent:b.accent,status:'ok'};save();console.log('OK',b.slug,'|',mo);res('ok')}
  else{if(/usage limit|rate limit|quota|429/i.test(log))stop='QUOTA';console.log('FAIL',b.slug,log.slice(-200).replace(/\n/g,' '));res('fail')}
  fs.rmSync(tmp,{recursive:true,force:true})})})}
let idx=0
await Promise.all(Array.from({length:4},async()=>{while(idx<jobs.length&&!stop){
 if(done>0&&done%20===0){const q=parseFloat(execSync('bash '+ROOT+'/scripts/desk/codex-quota.sh').toString());console.log('quota',q);if(q>=85){stop='QUOTA85';break}}
 const b=jobs[idx++];let r=await run(b);if(r==='fail'&&!stop){await new Promise(a=>setTimeout(a,120000));r=await run(b)}
 done++;if(r==='fail'){fails++;spec.books[b.slug]={accent:b.accent,status:'fail'};save();if(fails>=3&&!stop)stop='3FAILS'}else fails=0}}))
console.log('DONE',stop)
