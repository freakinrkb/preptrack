import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check,Palette,RotateCcw,X} from 'lucide-react';
import './theme.css';

const storage='preptrack.palette.v1';
const presets={Mint:'#9BE8C5',Ocean:'#38BDF8',Iris:'#9674FF',Orchid:'#EE72D6',Rose:'#FF637B',Amber:'#FFB337',Slate:'#ADB5C1'};
const clamp=x=>Math.max(0,Math.min(1,x));
function fromHex(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
 const v=Math.max(r,g,b),d=v-Math.min(r,g,b);
 const h=!d?0:v===r?(g-b)/d:v===g?2+(b-r)/d:4+(r-g)/d;
 return {h:(h*60+360)%360,s:v?d/v:0,v};
}
function toHex({h,s,v}){
 const channel=n=>{
   const k=(n+h/60)%6;
   return Math.round(255*v*(1-s*clamp(Math.min(k,4-k)))).toString(16).padStart(2,'0');
 };
 return ('#'+[5,3,1].map(channel).join('')).toUpperCase();
}
function read(){
 try{
  const hex=localStorage.getItem(storage);
  if(/^#[\da-f]{6}$/i.test(hex)&&hex.toUpperCase()!==presets.Mint)return fromHex(hex);
 }catch{}
 return null;
}
function apply(color){
 const root=document.documentElement;
 root.toggleAttribute('data-custom-palette',Boolean(color));
 const {h,s,v}=color||fromHex(presets.Mint);
 const strength=Math.min(1,s*1.48)*Math.min(1,v*4);
 const values={h,accent:(90*strength)+'%',tint:(57*strength)+'%',surface:(36*strength)+'%',quiet:(20*strength)+'%',
   lift:(v*5-3)+'%',sample:toHex({h,s,v})};
 for(const [name,value] of Object.entries(values)){
  if(color)root.style.setProperty('--pt-'+name,String(value));
  else root.style.removeProperty('--pt-'+name);
 }
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',color?'hsl('+h+' '+36*strength+'% '+(5+5*v)+'%)':'#101313');
}
// The landing page and Windows app have separate browser storage.
function initialize(){
 const url=new URL(window.location.href);
 const incoming=url.searchParams.get('palette');
 if(incoming!=='mint'&&!/^[0-9a-f]{6}$/i.test(incoming||''))return read();
 url.searchParams.delete('palette');
 history.replaceState(history.state,'',url);
 const color=incoming==='mint'||'#'+incoming.toUpperCase()===presets.Mint?null:fromHex('#'+incoming);
 save(color);
 return color;
}
function save(next){
 try{if(next)localStorage.setItem(storage,toHex(next));else localStorage.removeItem(storage)}catch{}
}
let currentPalette=initialize();
let selectedHere=currentPalette?toHex(currentPalette).slice(1):undefined;
export function carryPalette(event){
 const url=new URL(event.currentTarget.href);
 if(selectedHere)url.searchParams.set('palette',selectedHere);
 else url.searchParams.delete('palette');
 event.currentTarget.href=url.toString();
}
apply(currentPalette);

export default function ThemePicker(){
 const trigger=useRef(null),panel=useRef(null);
 const [open,setOpen]=useState(false),[color,setColor]=useState(currentPalette),[draft,setDraft]=useState(null);
 const current=color||fromHex(presets.Mint);
 const {h,s,v}=current,hex=toHex(current);
 function choose(next){
  currentPalette=next;
  selectedHere=next?toHex(next).slice(1):'mint';
  setColor(next);setDraft(null);apply(next);
  save(next);
 }
 function close(){setOpen(false);setDraft(null);trigger.current?.focus({preventScroll:true})}
 useEffect(()=>{
  function sync(e){
   if(e.key!==storage&&e.key!==null)return;
   currentPalette=read();
   selectedHere=currentPalette?toHex(currentPalette).slice(1):'mint';
   apply(currentPalette);setColor(currentPalette);setDraft(null);
  }
  window.addEventListener('storage',sync);
  return ()=>window.removeEventListener('storage',sync);
 },[]);
 useEffect(()=>{
  if(!open)return;
  const place=()=>{
   const box=trigger.current.getBoundingClientRect(),el=panel.current;
   el.style.right=Math.max(10,Math.min(innerWidth-el.offsetWidth-10,innerWidth-box.right))+'px';
   el.style.top=Math.max(8,Math.min(box.bottom+10,innerHeight-el.offsetHeight-10))+'px';
  };
  const outside=e=>{if(!trigger.current.contains(e.target)&&!panel.current.contains(e.target)){setOpen(false);setDraft(null)}};
  const escape=e=>{if(e.key==='Escape')close()};
  place();panel.current.focus({preventScroll:true});
  window.addEventListener('resize',place);
  document.addEventListener('pointerdown',outside);
  document.addEventListener('focusin',outside);
  document.addEventListener('keydown',escape);
  return ()=>{window.removeEventListener('resize',place);document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside);document.removeEventListener('keydown',escape)};
 },[open]);
 function point(e){
  const el=e.currentTarget,rect=el.getBoundingClientRect();
  if(e.type==='pointerdown'){if(e.button!==0)return;el.setPointerCapture(e.pointerId)}
  if(el.hasPointerCapture(e.pointerId))choose({h,s:clamp((e.clientX-rect.left)/rect.width),v:clamp(1-(e.clientY-rect.top)/rect.height)});
 }
 return <>
  <button ref={trigger} className="paint-trigger" aria-haspopup="dialog" aria-expanded={open} aria-label="Customize colors" title="Customize colors" onClick={()=>open?close():setOpen(true)}>
    <Palette size={16}/><span className="paint-spectrum"><i style={{left:h/3.6+'%'}}/></span>
  </button>
  {open&&createPortal(<section ref={panel} tabIndex={-1} className="paint-panel" role="dialog" aria-label="Customize colors" style={{'--hue':h}}>
   <header><strong>Theme color</strong><button onClick={close} aria-label="Close colors"><X size={18}/></button></header>
   <div className="paint-map" aria-hidden="true" onPointerDown={point} onPointerMove={point}>
    <i style={{left:s*100+'%',top:(1-v)*100+'%',background:hex}}/>
   </div>
   <input className="paint-spectrum" aria-label="Hue" type="range" min="0" max="360" value={Math.round(h)} onChange={e=>choose({...current,h:+e.target.value,s:s||.65,v:v||.9})}/>
   <div className="paint-row">
    <label className="paint-hex"><span style={{background:hex}}/><input aria-label="Hex color" spellCheck={false} maxLength={7} value={draft??hex} onBlur={()=>setDraft(null)} onChange={e=>{
     const t=e.target.value.trim();setDraft(t);
     if(/^#?[0-9a-f]{6}$/i.test(t)){
      const value='#'+t.replace('#','').toUpperCase();
      choose(value===presets.Mint?null:fromHex(value));
     }
    }}/></label>
    <button className="paint-reset" onClick={()=>choose(null)}><RotateCcw size={14}/>Reset</button>
   </div>
   <div className="paint-swatches">{Object.entries(presets).map(([name,value])=>
    <button key={name} title={name} aria-label={name} aria-pressed={value===hex} style={{background:value}} onClick={()=>choose(name==='Mint'?null:fromHex(value))}>
     {value===hex&&<Check size={15}/>}
    </button>)}</div>
   <footer>Saved in this browser<button onClick={close}>Done</button></footer>
  </section>,document.body)}
 </>;
}
