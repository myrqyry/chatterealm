import { BiomeType, BuildingType, ClassAbilityId } from '@chatterealm/shared';
import { GameRoom } from '../../models/GameRoom';
import { executeBrowserAction, executeViewerAction, resolveViewerAlias, ROOM_ACTIONS } from '../actionRegistry';
import { PLAYALONG_ACTIONS } from '../playalongGame';
import { roomParticipant } from '../roomParticipant';

test('viewer aliases and Playalong share the same allowed action set', ()=>{
 expect(PLAYALONG_ACTIONS).toBe(ROOM_ACTIONS);
 for(const action of ROOM_ACTIONS)expect(resolveViewerAlias(action)).toBe(action);
 for(const [alias,action] of [['spawn','join'],['north','up'],['south','down'],['east','right'],['west','left'],
   ['Move   Up','up'],['move right','right']])expect(resolveViewerAlias(alias)).toBe(action);
 for(const command of ['move_to','loot_item','inspect_item','move north','unknown'])
   expect(resolveViewerAlias(command)).toBeUndefined();
});

test('all browser action names are scoped and share authoritative room receipts',async()=>{
 const room=await GameRoom.create('registry-browser');
 const world=room.getGameState();
 world.npcs=[];world.buildings=[];world.items=[];
 const viewer=roomParticipant(room,'fixture','Scout');
 viewer.action('join');
 expect(executeViewerAction(room,'fixture','Scout','move_to').message).toBe('Unsupported action');
 expect(executeBrowserAction(room,'fixture','join',{})).toBeUndefined();
 expect(executeBrowserAction(room,'fixture','start_cataclysm',{})).toBeUndefined();
 expect(executeBrowserAction(room,'fixture','move',{direction:'unknown'}))
   .toMatchObject({success:false,message:'Invalid direction'});
 for(const [browser,action] of [['attack','attack'],['loot_nearby','loot'],['equip_best','equip'],
   ['heal','heal'],['search_nearby','search'],['stop_search','stopsearch']]){
  expect(executeBrowserAction(room,'fixture',browser,{})).toEqual(executeViewerAction(room,'fixture','Scout',action));
 }
});

test('inactive viewers can cancel searches and wandering without getting active actions',async()=>{
 const room=await GameRoom.create('registry-stop');
 const world=room.getGameState();
 world.npcs=[];world.items=[];
 const viewer=roomParticipant(room,'fixture','Scout');
 viewer.action('join');
 const player=world.players[0];
 world.buildings=[{id:'fixture-landmark', name:'Cottage', type:BuildingType.HOUSE,emoji:'🏠',description:'',
  position:{x:player.position.x+1,y:player.position.y},size:{width:1,height:1},isAccessible:false,spawnChance:1,
  terrainPreference:[BiomeType.PLAIN]}];
 expect(viewer.action('search').player?.buildingSearch?.status).toBe('searching');
 player.isAlive=false;
 expect(viewer.action('stopsearch').player?.buildingSearch?.status).toBe('interrupted');
 expect(viewer.action('heal').message).toBe('Join an active character first');
 player.isAlive=true;
 expect(viewer.action('wander').player?.wandering).toBe(true);
 player.isAlive=false;
 expect(viewer.action('wander').player?.wandering).toBe(false);
 player.isAlive=true;
 expect(viewer.action('wander').player?.wandering).toBe(true);
 player.isAlive=false;
 expect(viewer.action('stop').player?.wandering).toBe(false);
});

test('browser ability commands validate payloads and class matching', async()=>{
 const room=await GameRoom.create('registry-ability');
 const world=room.getGameState();
 world.npcs=[];world.buildings=[];world.items=[];
 const viewer=roomParticipant(room,'fixture','Scout');
 viewer.action('join');
 expect(resolveViewerAlias('plush_bash')).toBe('plushbash');
 expect(resolveViewerAlias('plush bash')).toBe('plushbash');
 expect(resolveViewerAlias('drum_roll')).toBe('drumroll');
 expect(resolveViewerAlias('steam_burst')).toBe('steamburst');
 expect(resolveViewerAlias('shieldbash')).toBe('plushbash');
 expect(resolveViewerAlias('backstab')).toBe('drumroll');
 expect(resolveViewerAlias('fireball')).toBe('steamburst');
 expect(executeBrowserAction(room,'fixture','ability',{})).toMatchObject({success:false,message:'Invalid ability'});
 expect(executeBrowserAction(room,'fixture','ability',{abilityId:'bogus'})).toMatchObject({success:false,message:'Invalid ability'});
 expect(executeBrowserAction(room,'fixture','ability',{abilityId:'shield_bash'})).toMatchObject({success:false,message:'No nearby target',abilityId:ClassAbilityId.PlushBash});
 expect(executeBrowserAction(room,'fixture','ability',{abilityId:'backstab'})).toMatchObject({success:false,message:'Ability does not match class',abilityId:ClassAbilityId.DrumRoll});
 expect(executeBrowserAction(room,'fixture','ability',{abilityId:'fireball'})).toMatchObject({success:false,message:'Ability does not match class',abilityId:ClassAbilityId.SteamBurst});
 expect(executeBrowserAction(room,'fixture','ability',{abilityId:ClassAbilityId.DrumRoll})).toMatchObject({success:false,message:'Ability does not match class'});
 expect(executeBrowserAction(room,'fixture','ability',{abilityId:ClassAbilityId.PlushBash,targetPosition:{x:'bad',y:2}})).toMatchObject({success:false,message:'Invalid target'});
 expect(viewer.action('plushbash').message).toBe('No nearby target');
 expect(viewer.action('steamburst').message).toBe('Ability does not match class');
 expect(viewer.action('shieldbash').message).toBe('No nearby target');
});
