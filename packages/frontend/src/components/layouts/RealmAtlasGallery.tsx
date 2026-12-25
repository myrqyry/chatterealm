import { useEffect,useState } from 'react';
import { ATLAS_KEYS, type AtlasKey } from '../../services/realmAtlas';
import { getAtlasArtwork } from '../../services/realmAtlasRenderer';
export default function RealmAtlasGallery(){
  const [open,setOpen]=useState(false);
  const [images,setImages]=useState<Partial<Record<AtlasKey,string>>>({});
  useEffect(()=>{
    if(!open)return;
    let count=0;
    const tick=()=>{
      const next:Partial<Record<AtlasKey,string>>={};
      for(const key of ATLAS_KEYS){const img=getAtlasArtwork(key);if(img)next[key]=img.src;}
      const length=Object.keys(next).length;
      setImages(old=>Object.keys(old).length===length?old:next);
      if(length===ATLAS_KEYS.length||++count>=100)clearInterval(timer);
    };
    const timer=setInterval(tick,150);tick();
    return()=>clearInterval(timer);
  },[open]);
  return <details open={open} onToggle={e=>setOpen(e.currentTarget.open)} style={{marginTop:24}}>
    <summary style={{cursor:'pointer'}}>World illustration atlas ({ATLAS_KEYS.length} sprites)</summary>
    {open&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(105px,1fr))',gap:10,marginTop:12}}>
      {ATLAS_KEYS.map(key=><figure key={key} style={{margin:0,padding:8,textAlign:'center',borderRadius:8,background:'#ede3cc',color:'#493b31'}}>
        <div style={{width:76,height:76,margin:'auto',display:'grid',placeItems:'center'}}>
          {images[key]?<img src={images[key]} alt={key} style={{width:76,height:76,objectFit:'contain'}}/>:<span style={{fontSize:11}}>Preparing…</span>}
        </div>
        <figcaption style={{fontSize:11}}>{key.replace(/-/g,' ')}</figcaption>
      </figure>)}
    </div>}
  </details>;
}
