/** Render-loop lookup: only a completed image is ever drawn. Bounded cold
 * conversions, in-flight deduplication, LRU eviction and failure backoff. */
export function createArtworkCache<T=HTMLImageElement>(load: (key:string)=>Promise<T>, capacity=96, concurrency=2) {
  const entries = new Map<string,{image?:T;pending:boolean;retryAt:number}>();
  let active=0;
  return {
    get(key:string):T|undefined{
      const old=entries.get(key);
      if(old){
        entries.delete(key);entries.set(key,old);
        if(old.pending||old.image||old.retryAt>Date.now())return old.image;
        entries.delete(key);
      }
      if(active>=concurrency)return;
      if(entries.size>=capacity){
        const removable=Array.from(entries).find(([,entry])=>!entry.pending);
        if(!removable)return;
        entries.delete(removable[0]);
      }
      const entry:{image?:T;pending:boolean;retryAt:number}={pending:true,retryAt:0};
      entries.set(key,entry);active++;
      try{
        void load(key).then(image=>{entry.image=image;}).catch(()=>{entry.retryAt=Date.now()+30000;})
          .finally(()=>{entry.pending=false;active--;});
      }catch{entry.pending=false;entry.retryAt=Date.now()+30000;active--;}
      return undefined;
    }
  };
}
