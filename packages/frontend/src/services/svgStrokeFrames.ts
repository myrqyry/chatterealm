/** Generate a small fixed sequence from the already-roughened SVG paths.
 * Preserve groups, transforms and paint order. Partial paths are drawn with
 * normalized stroke lengths; closed fills settle only once their turn ends.
 * The unchanged full SVG is the final frame, supplied by the caller. */
export function buildStrokeFrames(markup:string,steps=7):string[]{
  const doc=new DOMParser().parseFromString(markup,'image/svg+xml');
  const paths=Array.from(doc.querySelectorAll('path[d]')).filter(p=>!p.closest('defs,clipPath,mask,pattern'));
  if(!paths.length||paths.length>512)return [];
  const count=Math.max(2,Math.min(8,Math.floor(steps)));
  const root=doc.documentElement;
  const result:string[]=[];
  for(let i=1;i<count;i++){
    const progress=i/count*paths.length;
    const copy=root.cloneNode(true) as Element;
    const paint=Array.from(copy.querySelectorAll('path[d]')).filter(p=>!p.closest('defs,clipPath,mask,pattern'));
    paint.forEach((path,index)=>{
      const amount=progress-index;
      if(amount>=1)return;
      if(amount<=0){path.setAttribute('visibility','hidden');return;}
      const fill=path.getAttribute('fill');
      const stroke=path.getAttribute('stroke');
      path.setAttribute('fill','none');
      if(!stroke||stroke==='none')path.setAttribute('stroke',fill&&fill!=='none'?fill:'#5b4d3d');
      path.setAttribute('pathLength','1');
      path.setAttribute('stroke-dasharray','1 1');
      path.setAttribute('stroke-dashoffset',String(1-amount));
    });
    result.push(new XMLSerializer().serializeToString(copy));
  }
  return result;
}
