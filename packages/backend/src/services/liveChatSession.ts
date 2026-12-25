import { startChatbusLocal, type ChatbusObserver } from './chatbusLocal';
import type { ChatPlatform } from './chatbusGame';
type Connection={close():void};
type Starter=(env:NodeJS.ProcessEnv,observer:ChatbusObserver)=>Promise<Connection|undefined>;
interface Status {
  available:boolean;
  platform?:ChatPlatform;
  channel?:string;
  state:string;
  acceptedCommands:number;
}
/** One explicitly selected, receive-only provider connection for the local host.
 * A generation guards status callbacks from replaced/retired connections. */
export class LiveChatSession {
  private generation=0;
  private connection?:Connection;
  private current:Status;
  constructor(private modulePath:string|undefined,private start:Starter=(env,observer)=>startChatbusLocal(env,undefined,observer),private onCommand:()=>void=()=>{}){
    this.current={available:Boolean(modulePath),state:'disconnected',acceptedCommands:0};
  }
  status(){return {...this.current};}
  disconnect(){
    this.generation++;
    const connection=this.connection;this.connection=undefined;
    this.current={available:Boolean(this.modulePath),state:'disconnected',acceptedCommands:0};
    connection?.close();
  }
  async connect(platform:unknown,channel:unknown){
    if(!this.modulePath)throw Error('Local Chatbus module is not configured');
    if((platform!=='twitch'&&platform!=='kick')||typeof channel!=='string'||! /^[a-z0-9_-]{1,50}$/i.test(channel.trim()))throw Error('Choose Twitch or Kick and a valid channel name');
    const name=channel.trim().toLowerCase();
    this.disconnect();
    const generation=this.generation;
    const active=()=>generation===this.generation;
    this.current={available:true,platform,channel:name,state:'connecting',acceptedCommands:0};
    try{
      const connection=await this.start({CHATBUS_MODULE:this.modulePath,CHATBUS_CHANNELS:platform+':'+name,NODE_ENV:'development'},{
        accepting:active,
        onStateChange:(_target,state)=>{if(active())this.current.state=state;},
        onCommand:()=>{if(active()){this.current.acceptedCommands++;this.onCommand();}},
        onError:()=>{if(active()&&this.current.state!=='connected')this.current.state='error';}
      });
      if(!active()){connection?.close();return;}
      this.connection=connection;
      if(!connection)throw Error('Chatbus connection unavailable');
    }catch(error){
      if(active())this.current.state='error';
      throw error;
    }
  }
}
