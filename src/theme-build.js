// Compile the original green palette to theme-aware colors. Fall back to the
// original HSL channels when no custom theme is active, including transparency.
function paint(hex){
  const raw=hex.slice(1);
  const full=raw.length<5?[...raw].map(x=>x+x).join(''):raw;
  const [r,g,b,a=255]=full.match(/../g).map(v=>parseInt(v,16));
  if(g<=r||g<b)return hex;
  const low=Math.min(r,b),delta=g-low,light=(g+low)/510;
  const hue=120+60*(b-r)/delta;
  if(hue<90)return hex;
  const sat=delta/(255-Math.abs(g+low-255));
  const role=sat>.38?'accent':sat>.22?'tint':light<.26?'surface':'quiet';
  const brightness=(light*100).toFixed(3)+'%';
  const value=light<.26?'calc('+brightness+' + var(--pt-lift,0%))':brightness;
  return 'hsl(var(--pt-h,'+hue.toFixed(2)+') var(--pt-'+role+','+(sat*100).toFixed(3)+'%) '+value+
    (a===255?'':' / '+(a/255).toFixed(4))+')';
}

export function themeColors(){
  return {
    name:'preptrack-theme-colors',enforce:'pre',
    transform(source,id){
      if(!id.endsWith('.css')||id.includes('node_modules'))return;
      const css=source.replace('rgba(17,21,20,.94)','#111514f0');
      return css.replace(/([^{}]+)\{([^{}]+)\}/g,(rule,selector,body)=>{
        if(/difficulty-pill\.|\.easy\b|\.success\b|\.error\b/.test(selector))return rule;
        return selector+'{'+body.replace(/#(?:[a-f\d]{8}|[a-f\d]{6}|[a-f\d]{4}|[a-f\d]{3})\b/gi,paint)+'}';
      });
    }
  };
}
