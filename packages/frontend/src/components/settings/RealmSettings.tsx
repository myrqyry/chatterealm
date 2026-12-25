import { useState } from 'react';
import { Theme } from '@chatterealm/shared';
import { useClientStateStore } from '../../stores/clientStateStore';
import { soundService } from '../../services/soundService';
import MaterialDialog from '../ui/MaterialDialog';
import MaterialButton from '../ui/MaterialButton';
import { SettingSlider,MaterialDropdown } from '../shared/settings';

export default function RealmSettings(){
 const {unifiedSettings,updateAudioSettings,updateVisualSettings,resetAudioSettings}=useClientStateStore();
 const {audio,visual}=unifiedSettings;
 const [open,setOpen]=useState(false),[ready,setReady]=useState(soundService.ready),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function preview(){
  setBusy(true);setError('');
  try{
   await soundService.initialize();
   setReady(true);
   soundService.playClick();
   soundService.playAmbient();
  }catch{setError('Audio could not start. Try again.');}
  finally{setBusy(false);}
 }
 return <>
  <MaterialButton variant="outline" size="sm" aria-label="Realm settings" onClick={()=>{setReady(soundService.ready);setOpen(true);}}>Settings</MaterialButton>
  <MaterialDialog open={open} onClose={()=>setOpen(false)} title="Realm settings" description="Local display and audio preferences." maxWidth="sm" fullWidth>
   <div className="space-y-5">
    <section className="space-y-3">
     <h3 className="font-semibold">Audio</h3>
     <label className="flex items-center gap-2"><input type="checkbox" checked={audio.soundEnabled} onChange={e=>updateAudioSettings({soundEnabled:e.target.checked})}/>All sound</label>
     <SettingSlider label="Master volume" value={audio.audioMasterVolume} min={0} max={100} unit="%" onChange={audioMasterVolume=>updateAudioSettings({audioMasterVolume})}/>
     <SettingSlider label="Effects volume" value={audio.sfxVolume} min={0} max={100} unit="%" onChange={sfxVolume=>updateAudioSettings({sfxVolume})}/>
     <label className="flex items-center gap-2"><input type="checkbox" checked={audio.musicEnabled} onChange={e=>updateAudioSettings({musicEnabled:e.target.checked})}/>Ambient music</label>
     <SettingSlider label="Music volume" value={audio.musicVolume} min={0} max={100} unit="%" onChange={musicVolume=>updateAudioSettings({musicVolume})}/>
     <div className="flex flex-wrap gap-2">
      <MaterialButton disabled={busy||!audio.soundEnabled} onClick={preview}>{busy?'Starting audio…':ready?'Test sound':'Enable audio'}</MaterialButton>
      <MaterialButton variant="outline" onClick={resetAudioSettings}>Reset audio</MaterialButton>
     </div>
     {error&&<p role="alert">{error}</p>}
    </section>
    <section className="space-y-3 border-t border-outline pt-3">
     <h3 className="font-semibold">Appearance</h3>
     <MaterialDropdown label="Theme" value={visual.theme} options={[{value:Theme.AUTO,label:'System'},{value:Theme.LIGHT,label:'Light'},{value:Theme.DARK,label:'Dark'},{value:Theme.NIGHT,label:'Night'}]} onChange={theme=>updateVisualSettings({theme:theme as Theme})}/>
     <label className="flex items-center gap-2"><input type="checkbox" checked={visual.showGrid} onChange={e=>updateVisualSettings({showGrid:e.target.checked})}/>Show grid</label>
    </section>
   </div>
  </MaterialDialog>
 </>;
}
