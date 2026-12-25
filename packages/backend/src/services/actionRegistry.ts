import { BiomeType, CLASS_INFO, GAME_CONFIG, PlayerClass, ClassAbilityId, type Player as PlayerData, type Position, type AbilityTarget } from '@chatterealm/shared';
import type { GameRoom } from '../models/GameRoom';
import { Player } from '../models/Player';

interface Receipt { success: boolean; message?: string }
type BrowserPayload = Record<string, unknown>;
type Execute = (room: GameRoom, id: string, data?: BrowserPayload) => Receipt;
type ViewerGate = 'join' | 'active' | 'joined' | 'active-or-wandering';
interface ActionDescriptor {
  viewerGate: ViewerGate;
  browser?: string;
  aliases?: readonly string[];
  direction?: Position;
  execute: Execute;
}

const failure = (message:string):Receipt => ({success:false,message});
const success = (message = ''):Receipt => ({success:true,message});

const isPosition = (value:unknown):value is Position => {
  if (!value || typeof value !== 'object') return false;
  const p=value as {x?:unknown;y?:unknown};
  return Number.isInteger(p.x) && Number.isInteger(p.y);
};
const isPlayerClass = (value:unknown): value is PlayerClass =>
  typeof value === 'string' && (Object.values(PlayerClass) as string[]).includes(value);
const isAbilityId = (value:unknown): value is ClassAbilityId =>
  typeof value === 'string' && (Object.values(ClassAbilityId) as string[]).includes(value);
const abilityAliases: Record<string, ClassAbilityId> = {
  shield_bash: ClassAbilityId.PlushBash,
  backstab: ClassAbilityId.DrumRoll,
  fireball: ClassAbilityId.SteamBurst,
};
const normalizeAbilityId = (value:unknown): ClassAbilityId | undefined => {
  if (isAbilityId(value)) return value;
  return typeof value === 'string' ? abilityAliases[value] : undefined;
};
const moveTo = (room:GameRoom,id:string,target:unknown):Receipt => {
  if (!isPosition(target) || !room.getGameState().grid[target.y]?.[target.x]) return failure('Invalid position');
  return room.movePlayer(id,target);
};
const findPlayer = (room:GameRoom,id:string):PlayerData|undefined => room.getPlayers().find(p=>p.id===id);
const targetInDirection = (player:PlayerData, delta:Position):Position => ({
  x: player.position.x + delta.x, y: player.position.y + delta.y,
});

function direction(x:number,y:number,alias:string,name:string):ActionDescriptor {
  const delta={x,y};
  return { viewerGate:'active', aliases:[alias,'move '+name], direction:delta, execute:(room,id)=>{
    const player=findPlayer(room,id);
    if (!player) return failure('Join an active character first');
    const result:Receipt=room.movePlayer(id,targetInDirection(player,delta));
    return result.success?success():result;
  }};
}

const join:Execute = (room,id,data) => {
  if (findPlayer(room,id)) return success();
  const world=room.getGameState();
  if (world.players.length>=GAME_CONFIG.maxPlayers) return failure('Realm is full');
  const occupied=new Set([...world.players,...world.npcs,...world.buildings].map(e=>e.position.x+','+e.position.y));
  const center=world.cataclysmCircle.center;
  const spawn=world.grid.flat().filter(tile=>tile.type!==BiomeType.MOUNTAIN&&
      !occupied.has(tile.position.x+','+tile.position.y))
    .sort((a,b)=>Math.hypot(a.position.x-center.x,a.position.y-center.y)-
      Math.hypot(b.position.x-center.x,b.position.y-center.y))[0]?.position;
  if (!spawn) return failure('No free spawn location');
  const displayName=typeof data?.displayName==='string'?data.displayName:'Viewer';
  const requestedClass = typeof data?.class === "string" ? data.class.toLowerCase() : "";
  const playerClass = isPlayerClass(requestedClass) ? requestedClass : PlayerClass.MOCHI;
  const avatar=typeof data?.avatar==='string'&&data.avatar?data.avatar:CLASS_INFO[playerClass].emoji;
  room.addPlayer(new Player({ id, displayName, class:playerClass, avatar, position:{...spawn} }).getData());
  const participant=findPlayer(room,id);
  return participant?success(participant.isAlive?'Joined the realm':'Queued for next round'):failure('No free spawn location');
};

const attack:Execute = (room,id,data) => {
  if (data?.targetPosition!==undefined) {
    return isPosition(data.targetPosition)?room.attackEnemy(id,data.targetPosition):failure('Invalid attack position');
  }
  if (data?.targetId!==undefined) {
    const world=room.getGameState();
    const target=[...world.players,...world.npcs].find(p=>p.id===data.targetId&&p.isAlive&&p.id!==id);
    return target?room.attackEnemy(id,target.position):failure('No target found');
  }
  return room.attackNearby(id);
};

const ability:Execute = (room,id,data) => {
  const abilityId = normalizeAbilityId(data?.abilityId);
  if (!abilityId) return failure('Invalid ability');
  let target: AbilityTarget | undefined;
  const targetId = data?.targetId;
  if (targetId !== undefined) {
    if (typeof targetId !== 'string' || !targetId) return failure('Invalid target');
    target = { targetId };
  } else {
    const targetPosition = data?.targetPosition;
    if (targetPosition !== undefined) {
      if (!isPosition(targetPosition)) return failure('Invalid target');
      target = { targetPosition };
    }
  }
  return room.useClassAbility(id, abilityId, target);
};

const classAbility = (abilityId: ClassAbilityId): Execute => (room,id) =>
  room.useClassAbility(id, abilityId);

const search:Execute = (room,id,data) => {
  const buildingId=data?.buildingId;
  if (buildingId===undefined) return room.searchNearby(id);
  if (typeof buildingId!=='string'||buildingId.length<1||buildingId.length>128) return failure('Invalid landmark');
  return room.searchNearby(id,buildingId);
};

// The browser-only aliases are wire names, not additional viewer permissions.
// GameRoom remains the source of gameplay/round eligibility and outcomes.
const actions = {
  join: { viewerGate:'join', aliases:['spawn'], execute:join },
  up: direction(0,-1,'north','up'),
  left: direction(-1,0,'west','left'),
  down: direction(0,1,'south','down'),
  right: direction(1,0,'east','right'),
  attack: { viewerGate:'active', browser:'attack', execute:attack },
  plushbash: { viewerGate:'active', aliases:['plush_bash','plush bash','shieldbash','shield_bash','shield bash'], execute:classAbility(ClassAbilityId.PlushBash) },
  drumroll: { viewerGate:'active', aliases:['drum_roll','drum roll','backstab'], execute:classAbility(ClassAbilityId.DrumRoll) },
  steamburst: { viewerGate:'active', aliases:['steam_burst','steam burst','fireball'], execute:classAbility(ClassAbilityId.SteamBurst) },
  loot: { viewerGate:'active', browser:'loot_nearby', execute:(room,id)=>room.lootNearby(id) },
  equip: { viewerGate:'active', browser:'equip_best', execute:(room,id)=>room.equipBest(id) },
  heal: { viewerGate:'active', browser:'heal', execute:(room,id)=>room.healNearby(id) },
  wander: { viewerGate:'active-or-wandering', browser:'toggle_wander', execute:(room,id)=>room.toggleWander(id) },
  stop: { viewerGate:'joined', browser:'stop_wander', execute:(room,id)=>room.toggleWander(id,true) },
  search: { viewerGate:'active', browser:'search_nearby', execute:search },
  stopsearch: { viewerGate:'joined', browser:'stop_search', execute:(room,id)=>room.stopSearch(id) },
} satisfies Record<string,ActionDescriptor>;
export type RoomAction = keyof typeof actions;
export const ROOM_ACTIONS:readonly RoomAction[] = Object.freeze(Object.keys(actions) as RoomAction[]);
const viewerActions=new Map<string,ActionDescriptor>();
const viewerAliases=new Map<string,RoomAction>();
const directions=new Map<string,Position>();
const browserActions=new Map<string,Execute>();

for (const key of ROOM_ACTIONS) {
  const action:ActionDescriptor=actions[key];
  viewerActions.set(key,action);
  viewerAliases.set(key,key);
  for (const alias of action.aliases??[]) viewerAliases.set(alias,key);
  if (action.direction) directions.set(key,action.direction);
  if (action.browser) browserActions.set(action.browser,action.execute);
}

type ItemAction=(room:GameRoom,id:string,itemId:string)=>Receipt;
const itemCommand=(execute:ItemAction):Execute=>(room,id,data)=>
  typeof data?.itemId==='string'?execute(room,id,data.itemId):failure('Missing item');

browserActions.set('ability', ability);
browserActions.set('move',(room,id,data)=>{
  if (data?.position!==undefined) return moveTo(room,id,data.position);
  const player=findPlayer(room,id);
  const delta=typeof data?.direction==='string'?directions.get(data.direction):undefined;
  return player&&delta?moveTo(room,id,targetInDirection(player,delta)):failure('Invalid direction');
});
browserActions.set('move_to',(room,id,data)=>moveTo(room,id,data?.target??data?.position));
browserActions.set('pickup',itemCommand((room,id,item)=>room.pickupItem(id,item)));
browserActions.set('loot_item',itemCommand((room,id,item)=>room.lootItem(id,item)));
browserActions.set('inspect_item',itemCommand((room,id,item)=>room.inspectItem(id,item)));
browserActions.set('use_item',itemCommand((room,id,item)=>room.useItem(id,item)));

export function resolveViewerAlias(command:string):RoomAction|undefined {
  return viewerAliases.get(command.trim().toLowerCase().replace(/\s+/g,' '));
}

export function executeViewerAction(room:GameRoom,id:string,displayName:string,command:string,avatar?:string,extraData?:Record<string,unknown>):Receipt {
  const action=viewerActions.get(command) ?? viewerActions.get(resolveViewerAlias(command) ?? command);
  if (!action) return failure('Unsupported action');
  const player=findPlayer(room,id);
  const {viewerGate}=action;
  const eligible=viewerGate==='join'||player?.isAlive||
    (player&&(viewerGate==='joined'||(viewerGate==='active-or-wandering'&&room.isWandering(id))));
  if (!eligible) return failure('Join an active character first');
  return action.execute(room,id,viewerGate==='join'?{displayName,avatar,...extraData}:undefined);
}

export function executeBrowserAction(room:GameRoom,id:string,command:string,payload:unknown):Receipt|undefined {
  const data=payload&&typeof payload==='object'?payload as BrowserPayload:undefined;
  return browserActions.get(command)?.(room,id,data);
}
