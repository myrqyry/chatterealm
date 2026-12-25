import { GAME_CONFIG, ItemType, BiomeType, type Building, type GameWorld } from '@chatterealm/shared';
import { LootManager } from './LootManager';
import { Player, Item, Position, LootResult } from '@chatterealm/shared/types/game';
import { CataclysmService } from './CataclysmService';

export class LootService extends LootManager {
  private cataclysmService: CataclysmService | null;

  constructor(cataclysmService?: CataclysmService) {
    super();
    this.cataclysmService = cataclysmService || null;
  }

  private searches = new Map<string,{building:Building;position:Position;hp:number;next:number;found:number;total:number}>();

  private distance(player:Player,building:Building){
    const {x,y}=player.position, p=building.position;
    return Math.max(0,p.x-x,x-(p.x+building.size.width-1),p.y-y,y-(p.y+building.size.height-1));
  }

  public searchNearby(id:string,world:GameWorld):LootResult {
    const player=world.players.find(p=>p.id===id);
    if(!player)return {success:false,message:'Player not found'};
    const nearby=world.buildings.filter(b=>this.distance(player,b)<=GAME_CONFIG.lootInteractionRadius)
      .sort((a,b)=>this.distance(player,a)-this.distance(player,b)||a.id.localeCompare(b.id));
    const building=nearby.find(b=>(b.suppliesRemaining??3)>0&&!Array.from(this.searches.values()).some(s=>s.building===b));
    return building?this.startLooting(id,building.id,world):{success:false,message:nearby.length?'Nearby landmarks are searched or occupied':'No landmark nearby'};
  }

  public startLooting(playerId:string,buildingId:string,world:GameWorld,now=Date.now()):LootResult {
    const player=world.players.find(p=>p.id===playerId),building=world.buildings.find(b=>b.id===buildingId);
    if(!player||!building||this.distance(player,building)>GAME_CONFIG.lootInteractionRadius)return {success:false,message:'No landmark nearby'};
    if(this.searches.has(playerId))return {success:false,message:'Already searching'};
    if(this.checkForInterruptions({playerId},world))return {success:false,message:'Too dangerous to search'};
    if(player.inventory.length>=32)return {success:false,message:'Inventory full'};
    if(Array.from(this.searches.values()).some(s=>s.building===building))return {success:false,message:'Landmark is being searched'};
    const total=building.suppliesRemaining??building.maxSupplies??3;
    if(total<=0)return {success:false,message:'Landmark already searched'};
    building.maxSupplies??=total;
    building.suppliesRemaining=total;
    const message='Searching '+building.name;
    player.buildingSearch={buildingId,buildingName:building.name,status:'searching',found:0,total,message};
    this.searches.set(playerId,{building,position:{...player.position},hp:player.stats.hp,next:now+2000,found:0,total});
    return {success:true,message};
  }

  public cancelSearch(id:string,world:GameWorld,reason='Search interrupted'):LootResult {
    const session=this.searches.get(id);
    if(!session)return {success:false,message:'Not searching'};
    this.searches.delete(id);
    const player=world.players.find(p=>p.id===id);
    if(player?.buildingSearch)player.buildingSearch={...player.buildingSearch,status:'interrupted',message:reason};
    return {success:true,message:reason};
  }

  public update(world:GameWorld,now=Date.now(), onComplete?: (player: Player, building: Building) => void):void {
    for(const [id,session] of this.searches){
      const player=world.players.find(p=>p.id===id);
      if(!player||!world.buildings.includes(session.building)||this.checkForInterruptions({playerId:id},world)
          ||player.position.x!==session.position.x||player.position.y!==session.position.y
          ||player.stats.hp<session.hp||player.inventory.length>=32){
        this.cancelSearch(id,world,'Search interrupted');continue;
      }
      session.hp=player.stats.hp;
      while(now>=session.next&&session.found<session.total){
        if(player.inventory.length>=32){this.cancelSearch(id,world,'Inventory full');break;}
        const terrain=world.grid[session.building.position.y]?.[session.building.position.x];
        const item=this.generateTerrainBasedLoot(
          player.position,
          terrain?.type??BiomeType.PLAIN,
          false,
          {
            preferredItemTypes: session.building.preferredItemTypes,
            rarityWeights: session.building.rarityWeights,
          }
        );
        if(!item){this.cancelSearch(id,world,'No supply recovered');break;}
        // Unique across resumes and shared searchers; stock is consumed only after award.
        item.id='search_'+session.building.id+'_'+session.building.suppliesRemaining;
        player.inventory.push({...item,position:undefined,ownerId:id,isHidden:false,canBeLooted:true,revealProgress:1});
        session.building.suppliesRemaining!--;
        session.found++;
        session.next+=2000;
        const complete=session.found===session.total;
        player.buildingSearch={buildingId:session.building.id,buildingName:session.building.name,status:complete?'complete':'searching',
          found:session.found,total:session.total,message:complete?'Search complete':'Recovered '+item.name};
        if(complete){this.searches.delete(id);onComplete?.(player,session.building);}
      }
    }
  }

  private checkForInterruptions(session:{playerId:string},world:GameWorld):boolean {
    const player=world.players.find(p=>p.id===session.playerId);
    if(!player||!player.isAlive||world.phase==='rebirth'||world.round?.status==='resolved')return true;
    if(world.npcs.some(n=>n.isAlive&&Math.max(Math.abs(n.position.x-player.position.x),Math.abs(n.position.y-player.position.y))<=2))return true;
    return this.cataclysmService?.isInCataclysmCircle(player.position,world)??(world.cataclysmCircle.isActive&&Math.hypot(player.position.x-world.cataclysmCircle.center.x,player.position.y-world.cataclysmCircle.center.y)>world.cataclysmCircle.radius);
  }

  public pickupItem(playerId: string, itemId: string, items: Item[], players: Player[]): any {
    const player = players.find(p => p.id === playerId);
    if (!player) return { success: false, message: 'Player not found' };

    const itemIndex = items.findIndex(i => i.id === itemId);
    if (itemIndex === -1) return { success: false, message: 'Item not found' };

    const item = items[itemIndex];
    if (!item.position || Math.max(Math.abs(item.position.x-player.position.x),Math.abs(item.position.y-player.position.y)) > GAME_CONFIG.lootInteractionRadius) {
      return { success: false, message: 'Item is too far away' };
    }
    if (item.isHidden || !item.canBeLooted || item.revealProgress < 1) return { success: false, message: 'Item is not revealed' };
    if (player.inventory.length >= 32) return { success: false, message: 'Inventory full' };
    items.splice(itemIndex, 1);
    player.inventory.push({ ...item, position: undefined, ownerId: player.id });

    return { success: true, message: `Picked up ${item.name}` };
  }

  public useItem(playerId: string, itemId: string, players: Player[]): any {
    const player = players.find(p => p.id === playerId);
    if (!player) return { success: false, message: 'Player not found' };

    const itemIndex = player.inventory.findIndex(i => i.id === itemId);
    if (itemIndex === -1) return { success: false, message: 'Item not found in inventory' };

    const item = player.inventory[itemIndex];
    if (item.type !== ItemType.CONSUMABLE || !(Number(item.stats?.hp) > 0)) return { success: false, message: 'Not a healing consumable' };
    if (player.stats.hp >= player.stats.maxHp) return { success: false, message: 'Health is full' };
    player.stats.hp = Math.min(player.stats.maxHp, player.stats.hp + Number(item.stats?.hp));
    player.health = player.stats.hp;
    player.inventory.splice(itemIndex, 1);

    return { success: true, message: `Used ${item.name}` };
  }

  public inspectItem(playerId: string, itemId: string, items: Item[], players: Player[]): any {
    const item = items.find(i => i.id === itemId);
    if (!item) return { success: false, message: 'Item not found' };

    return { success: true, message: `You inspect the ${item.name}. ${item.description}` };
  }
}