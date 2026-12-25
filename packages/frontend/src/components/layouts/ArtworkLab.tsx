import { useState } from 'react';
import RealmAtlasGallery from './RealmAtlasGallery';
import SVGAvatarUpload from '../character/SVGAvatarUpload';
import { artworkImageUrl } from '../../services/assetConverter';
import { isStaticPreviewMode } from '../../utils/staticPreview';
export default function ArtworkLab(){
  const [result,setResult]=useState('');
  const returnHref = isStaticPreviewMode() ? import.meta.env.BASE_URL : '/playtest';
  const returnLabel = isStaticPreviewMode() ? 'Return to preview' : 'Return to playtest';
  return <main style={{maxWidth:720,margin:'auto',padding:24,color:'#eee',background:'#29251f',minHeight:'100vh'}}>
    <h1 style={{fontSize:24}}>Realm artwork</h1>
    <p>Raster images are traced locally into vector paths, then drawn with Sketchy Chat's shared Roughifier. SVG inputs go straight to the vector renderer.</p>
    <SVGAvatarUpload onAvatarSelect={(_,rough)=>setResult(rough)}/>
    {result&&<div><h2>Selected artwork</h2><img alt="Selected artwork" src={artworkImageUrl(result)} style={{width:192,height:192,objectFit:'contain'}}/><p><a download="realm-artwork.svg" href={artworkImageUrl(result)}>Save SVG</a></p></div>}
    <RealmAtlasGallery />
    <p><a href={returnHref}>{returnLabel}</a></p>
  </main>;
}
