import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLevel, platformY, safeGap, STEP_HEIGHT } from './generator';
import { newGame, resetStage, tick, hurt, reroute, nextStage, earn, jumpSpeed, travelSpeed } from './engine';
import { EMPTY_INPUT, PHYSICS, MAX_FRUIT, MAX_HP, MAX_LIVES, type Scene } from './model';
import { parseGame, SeaKidStore, SAVE_KEY } from './persistence';

test('fractional generation respects unbuffed reach at both lift extremes across 1800 routes',()=>{
  let fractional=0,moving=0;
  for(const world of [1,2,3,4,8,9,16,40,100,10000])for(const scene of [0,1,2] as Scene[])for(let seed=0;seed<60;seed++){
    const l=generateLevel(world,scene,seed);
    assert.equal(l.platforms.at(-1)!.x+l.platforms.at(-1)!.w,PHYSICS.length);
    let pits=0;
    assert.equal(l.generatorVersion,3);
    for(let i=1;i<l.platforms.length;i++){
      const a=l.platforms[i-1],b=l.platforms[i],gap=b.x-a.x-a.w;
      assert.ok(gap<=safeGap(a,b)+.11,`unreachable world=${world} scene=${scene} seed=${seed} gap=${gap}`);
      assert.ok(b.w>=120);
      if(!Number.isInteger(b.x))fractional++;
      if(['rise','sink','fall'].includes(b.kind)){assert.ok(world>8);moving++;}
      if(b.x<PHYSICS.length-(scene===2?PHYSICS.arena:420)){
        const dy=Math.abs(b.y-a.y);
        assert.ok([1,2,3,4].includes(dy/STEP_HEIGHT));
        assert.ok(dy+a.amplitude+b.amplitude<=84);
        if(gap>.01){assert.ok(gap>PHYSICS.width);pits++;}
      }
      if(scene===2&&world<8&&b.x>=PHYSICS.length-PHYSICS.arena)assert.ok(gap<=.01);
    }
    assert.ok(pits>=4);
  }
  assert.ok(fractional>100&&moving>100);
});
test('seeds reproduce terrain; same difficulty yields distinct layouts',()=>{
  assert.deepEqual(generateLevel(16,1,10),generateLevel(16,1,10));
  assert.notDeepEqual(generateLevel(16,1,10).platforms,generateLevel(16,1,11).platforms);
  assert.throws(()=>generateLevel(NaN,0,1));
});
test('basic sprint jumps genuinely cross generated difficult gaps with fixed-step physics',()=>{
  for(let seed=0;seed<15;seed++){
    const g=newGame(seed,'test');g.level=generateLevel(40,1,seed);g.level.enemies=[];g.level.traps=[];g.level.pickups=[];resetStage(g,true);
    for(let frame=0;frame<120*110&&g.phase==='playing';frame++){
      const p=g.player,ground=p.grounded===null?null:g.level.platforms[p.grounded];
      const jump=!!ground&&p.x+PHYSICS.width>ground.x+ground.w-42;
      tick(g,{...EMPTY_INPUT,right:true,run:true,jump},1/120);
    }
    assert.equal(g.phase,'settlement',`base hero failed generated route seed=${seed} at ${g.player.x}`);
  }
});
test('base jumps without sprint clear all three biomes, including lifts and boss pits',()=>{
  for(const world of [1,9,40])for(const scene of [0,1,2] as Scene[])for(let seed=0;seed<8;seed++){
    const g=newGame(seed,'walk');g.level=generateLevel(world,scene,seed);
    g.level.enemies=[];g.level.traps=[];g.level.pickups=[];resetStage(g,true);g.boss.hp=0;
    for(let frame=0;frame<120*90&&g.phase==='playing'&&g.player.x<PHYSICS.length-75;frame++){
      const p=g.player,ground=p.grounded===null?null:g.level.platforms[p.grounded];
      const jump=!!ground&&p.x+PHYSICS.width>ground.x+ground.w-42;
      tick(g,{...EMPTY_INPUT,right:true,jump},1/120);
    }
    assert.ok(g.player.x>=PHYSICS.length-75,`walk ${world}/${scene}/${seed} at ${g.player.x}`);
  }
});
test('each fruit improves both speeds and jump height, capped at ten',()=>{
  const g=newGame(1,'test'),p=g.player;
  g.level.enemies=[];g.level.traps=[];
  for(let i=0;i<=MAX_FRUIT;i++){
    const walk=travelSpeed(p,false),run=travelSpeed(p,true),jump=jumpSpeed(p);
    g.level.pickups=[{id:'fruit'+i,kind:(['apple','banana','grapes'] as const)[i%3],platform:0,x:p.x+14,y:p.y+24}];
    tick(g,EMPTY_INPUT,1/120);
    assert.equal(p.fruit,Math.min(i+1,MAX_FRUIT));
    assert.equal(travelSpeed(p,false)>walk&&travelSpeed(p,true)>run&&jumpSpeed(p)>jump,i<MAX_FRUIT);
  }
  assert.equal(g.score,550);
  tick(g,{...EMPTY_INPUT,jump:true},1/120);
  assert.ok(p.vy < -PHYSICS.jump);
  p.scooter=true;p.tier=2;assert.equal(travelSpeed(p,true),PHYSICS.maxSpeed);
  hurt(g,200);assert.equal(p.hp,4);assert.equal(p.fruit,7);assert.equal(p.scooter,false);assert.equal(p.tier,1);
  assert.ok(travelSpeed(p,true)<PHYSICS.maxSpeed);
});
test('damage weakens equipment together, respects brief protection and keeps the basic hammer',()=>{
  const g=newGame(1,'test');g.player.weapon='firewheel';g.player.tier=2;
  hurt(g,200);assert.equal(g.player.tier,1);assert.ok(g.player.vx<0);hurt(g,200);assert.equal(g.player.tier,1);
  g.player.invulnerable=0;hurt(g,200);assert.equal(g.player.tier,0);
  g.player.invulnerable=0;g.player.vx=0;hurt(g,200);assert.ok(g.player.vx<0);assert.equal(g.player.weapon,'hammer');assert.equal(g.phase,'playing');
  g.player.invulnerable=0;hurt(g,200);assert.equal(g.player.hp,1);assert.ok(g.player.vx<0);assert.equal(g.phase,'playing');
});
test('ring rescues one sea fall only; death keeps route and score but clears equipment',()=>{
  const g=newGame(1,'test');g.level=generateLevel(4,1,1);resetStage(g,true);g.player.ring=true;g.player.weapon='firewheel';g.player.y=660;g.player.grounded=null;
  tick(g,EMPTY_INPUT,1/120);assert.equal(g.player.ring,false);assert.equal(g.phase,'playing');assert.equal(g.player.weapon,'firewheel');
  const original=JSON.stringify(g.level.platforms);g.farthest=900;g.score=300;g.player.y=660;g.player.grounded=null;tick(g,EMPTY_INPUT,1/120);assert.equal(g.phase,'dead');
  for(let n=0;n<100;n++)tick(g,EMPTY_INPUT,1/120);
  assert.equal(g.player.weapon,'none');assert.equal(g.farthest,900);assert.equal(g.score,300);assert.equal(JSON.stringify(g.level.platforms),original);
  g.level=generateLevel(8,2,3);resetStage(g,true);g.player.ring=true;g.player.y=660;g.player.grounded=null;tick(g,EMPTY_INPUT,1/120);assert.equal(g.phase,'dead');
});
test('route changes preserve both scores, stage progression adds only one route length',()=>{
  const g=newGame(1,'test');g.farthest=2000;earn(g,'p1',100);earn(g,'p1',100);assert.equal(g.score,100);
  g.player.hp=2;g.lives=7;g.player.fruit=4;g.player.tier=2;g.player.weapon='hammer';reroute(g,2);assert.equal(g.score,100);assert.equal(g.farthest,2000);assert.equal(g.player.tier,2);
  nextStage(g);assert.equal(g.completedDistance,PHYSICS.length);assert.equal(g.farthest,0);assert.equal(g.level.scene,1);
  nextStage(g);nextStage(g);assert.equal(g.level.scene,0);assert.equal(g.level.world,2);
  assert.equal(g.player.hp,2);assert.equal(g.lives,7);assert.equal(g.player.fruit,4);
});
test('boss arena locks and supplies a weapon, eight bosses rotate; collapse resets',()=>{
  const g=newGame(1,'test');g.level=generateLevel(9,2,33);resetStage(g,true);
  assert.equal(g.boss.kind,0);const start=PHYSICS.length-PHYSICS.arena;
  assert.ok(g.level.pickups.some(p=>p.kind==='hammer'&&p.x>start));
  g.player.x=start+30;tick(g,EMPTY_INPUT,1/120);assert.equal(g.boss.active,true);
  for(let i=0;i<120;i++)tick(g,{...EMPTY_INPUT,left:true},1/120);assert.ok(g.player.x>=start);
  const fall={id:1,x:0,y:430,w:150,kind:'fall' as const,amplitude:0,phase:0,period:4};
  assert.equal(platformY(fall,.5,{'1':0}),430);assert.ok(platformY(fall,2,{'1':0})>700);assert.equal(platformY(fall,5,{'1':0}),430);
});
test('saved game validates, resumes identical geometry, invalid/future data never overwrites',()=>{
  const memory=new Map<string,string>();const port={getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,v:string)=>{memory.set(key,v);}};
  const s=new SeaKidStore(port);assert.equal(s.load(),null);const g=newGame(13,'test');s.save(g);
  const loaded=new SeaKidStore(port).load()!;assert.deepEqual(loaded,g);
  assert.throws(()=>parseGame({...g,player:{...g.player,x:NaN}}));
  assert.throws(()=>parseGame({...g,level:{...g.level,platforms:[]}}));
  assert.throws(()=>parseGame({...g,schemaVersion:3}));
  for(const raw of ['broken',JSON.stringify({...g,schemaVersion:3})]){
    memory.set(SAVE_KEY,raw);const bad=new SeaKidStore(port);assert.throws(()=>bad.load());assert.throws(()=>bad.save(g));assert.equal(memory.get(SAVE_KEY),raw);
  }
});
test('write failures and concurrent tabs preserve last valid snapshot',()=>{
  let raw:string|null=null;let fail=false;const port={getItem:()=>raw,setItem:(_key:string,v:string)=>{if(fail)throw new Error('quota');raw=v;}};
  const s=new SeaKidStore(port);s.load();const g=newGame(3,'test');s.save(g);const old=raw;const revision=g.revision;
  fail=true;g.score=5;assert.throws(()=>s.save(g));assert.equal(raw,old);assert.equal(g.revision,revision);
  fail=false;s.save(g);const another=new SeaKidStore(port);const copy=another.load()!;copy.score=77;another.save(copy);const otherRaw=raw;
  assert.throws(()=>s.save(g));assert.equal(raw,otherRaw);
});

test('all eight bosses can be defeated with the base hammer, preserving automatic stage progression',()=>{
  for(let world=1;world<=8;world++){
    const g=newGame(world,'boss-test');g.level=generateLevel(world,2,world);resetStage(g,true);
    const floor=g.level.platforms.at(-1)!;
    g.player.x=floor.x+Math.max(30,floor.w/2-100);g.player.y=floor.y-PHYSICS.height;g.player.grounded=floor.id;g.player.weapon='hammer';g.boss.active=true;
    for(let frame=0;frame<120*90&&g.phase==='playing';frame++)tick(g,{...EMPTY_INPUT,attack:true},1/120);
    assert.equal(g.phase,'settlement',`boss ${world} remained hp=${g.boss.hp}`);
    assert.ok(g.score>=1000+world*100);
    for(let frame=0;frame<240;frame++)tick(g,EMPTY_INPUT,1/120);
    assert.equal(g.level.world,world+1);assert.equal(g.level.scene,0);
    assert.equal(g.player.weapon,'hammer');
  }
});

test('contact hazards and shots cost one heart per hit, including simultaneous collisions',()=>{
  for(const kind of ['rock','flame','boulder','water-shot','fire-shot','ink-shot'] as const){
    const g=newGame(3,'test'),p=g.player;
    g.level.enemies=[];g.level.traps=[];
    if(kind==='rock'||kind==='flame')g.level.traps.push({kind,phase:2,x:p.x+14,platform:0,fired:-99});
    else g.shots.push({kind,x:p.x+14,y:p.y+15,vx:0,vy:0,life:2,hit:[],friendly:false});
    tick(g,EMPTY_INPUT,1/120);assert.equal(p.hp,4,kind);
    hurt(g,200);assert.equal(p.hp,4);
  }
  const g=newGame(4,'test');
  for(let i=1;i<=5;i++){
    g.player.invulnerable=0;
    hurt(g,120);assert.equal(g.player.hp,5-i);
    assert.equal(g.phase,i===5?'dead':'playing');
  }
  assert.equal(g.lives,9);assert.equal(g.deaths,1);
  const resumed=parseGame(JSON.parse(JSON.stringify(g)));
  for(let i=0;i<120;i++)tick(resumed,EMPTY_INPUT,1/120);
  assert.equal(resumed.player.hp,5);assert.equal(resumed.lives,9);
});

test('walking into a real jungle pit consumes one life even with a ring, ten lives end the run',()=>{
  const g=newGame(1,'test');g.level.enemies=[];g.level.traps=[];g.level.pickups=[];
  const pit=g.level.platforms.find((p,i,a)=>i>0&&p.x-a[i-1].x-a[i-1].w>40)!;
  const bank=g.level.platforms[pit.id-1];
  for(let remaining=9;remaining>=0;remaining--){
    Object.assign(g.player,{grounded:bank.id,x:bank.x+bank.w-60,y:bank.y-PHYSICS.height,ring:true,fruit:5});
    for(let n=0;n<180&&g.phase==='playing';n++)tick(g,{...EMPTY_INPUT,right:g.player.x<bank.x+bank.w-12},1/120);
    assert.equal(g.lives,remaining);assert.equal(g.phase,remaining?'dead':'gameOver');
    assert.equal(g.player.hp,0);
    for(let n=0;n<120;n++)tick(g,EMPTY_INPUT,1/120);
    if(remaining){assert.equal(g.player.hp,MAX_HP);assert.equal(g.player.fruit,0);assert.equal(g.player.x,70);}
  }
  const saved=JSON.stringify(g);
  reroute(g,76);hurt(g,120);tick(g,EMPTY_INPUT,1/120);
  assert.equal(JSON.stringify(g),saved);assert.equal(parseGame(JSON.parse(saved)).phase,'gameOver');
  assert.equal(newGame(5,'new').lives,MAX_LIVES);
});

test('v1 saves keep old geometry, score and a rollback copy; corrupt counters are rejected',()=>{
  const g=newGame(3,'test');
  const {lives,player,...rest}=g;
  const {fruit,hp,...oldPlayer}=player;
  for(const generatorVersion of [1,2]){
    const legacy={...rest,player:oldPlayer,schemaVersion:1,level:{...g.level,generatorVersion},deaths:88,score:1500};
    const raw=JSON.stringify(legacy),memory=new Map([[SAVE_KEY,raw]]);
    const store=new SeaKidStore({getItem:key=>memory.get(key)??null,setItem:(key,v)=>memory.set(key,v)});
    const migrated=store.load()!;
    assert.equal(migrated.lives,lives);assert.equal(migrated.player.hp,hp);assert.equal(migrated.player.fruit,fruit);
    assert.equal(migrated.score,1500);assert.deepEqual(migrated.level,legacy.level);
    store.save(migrated);assert.equal(memory.get(SAVE_KEY+':before-v2'),raw);
    assert.deepEqual(store.load(),migrated);
  }
  for(const bad of [{lives:0},{lives:11},{lives:1.5},{phase:'gameOver'},{level:{...g.level,generatorVersion:4}}])
    assert.throws(()=>parseGame({...g,...bad}));
  for(const bad of [{hp:0},{hp:6},{hp:3.5},{fruit:-1},{fruit:11},{fruit:undefined}])
    assert.throws(()=>parseGame({...g,player:{...player,...bad}}));
});

test('a fatal shot at the finish ends the run once before settlement and survives reload',()=>{
  const g=newGame(8,'finish'),floor=g.level.platforms.at(-1)!;
  g.level.enemies=[];g.level.traps=[];g.lives=1;
  Object.assign(g.player,{hp:1,x:PHYSICS.length-65,y:floor.y-PHYSICS.height,grounded:floor.id});
  for(let i=0;i<2;i++)g.shots.push({kind:'water-shot',x:g.player.x+14,y:g.player.y+24,vx:0,vy:0,life:2,hit:[],friendly:false});
  tick(g,EMPTY_INPUT,1/120);
  assert.equal(g.phase,'gameOver');assert.equal(g.deaths,1);assert.equal(g.shots.length,0);
  assert.equal(parseGame(JSON.parse(JSON.stringify(g))).lives,0);
});
