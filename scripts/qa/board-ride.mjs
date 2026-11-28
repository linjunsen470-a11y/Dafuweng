import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import {createServer} from 'vite';
import {GameState} from '../../src/game/GameState.js';
import {boardClearance,boardHudFraction} from './board-clearance.mjs';
import {executablePath} from './browser-path.mjs';

await mkdir('/tmp/dafuweng-qa', {recursive:true});
const output=await mkdtemp('/tmp/dafuweng-qa/board-ride-');

function readRide() {
  const manager = boardQA.pawnManager;
  const pawn = manager.pawns[0];
  const spirit = manager.godAuraMeshes.get(0);
  const tooltip = document.querySelector('.board-tip');
  return {
    cast: manager.pawns.map(p => p.skin.model),
    attached: spirit.userData.type,
    onPawn: spirit.parent === pawn.mesh && spirit.userData.ornament?.parent === spirit,
    modelReady: spirit.userData.ready,
    position: spirit.getWorldPosition(spirit.position.clone()).toArray(),
    hover: tooltip?.hidden ? null : tooltip?.textContent,
    clip: pawn.skin.name,
    overflow: Math.max(0,document.documentElement.scrollWidth-innerWidth),
    wheels: pawn.wheels.length,
    count: Number(document.querySelector('#dice-count-select').value)
  };
}

const server=await createServer({cacheDir:'node_modules/.vite-ride',plugins:[{name:'qa-controller',transform(code,id){
  if(id.endsWith('/src/main.js'))return code.replace('new GameController();','window.boardQA = new GameController();');
}}],server:{host:'127.0.0.1',port:5194,strictPort:true,hmr:false,watch:null}});
await server.listen();
let browser;
const results={};
try{
  browser=await puppeteer.launch({executablePath,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  for(const [size,width,height,vehicle,count] of [['mobile',390,844,'MOTOR',2],['desktop',1440,900,'CAR',3]]){
    const page=await browser.newPage();
    page.setDefaultTimeout(120000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
    await page.setViewport({width,height,isMobile:size==='mobile',hasTouch:size==='mobile'});
    await page.evaluateOnNewDocument(()=>localStorage.setItem('fortune-empire:tutorial-seen','1'));
    await page.goto('http://127.0.0.1:5194/');
    await page.waitForFunction(()=>window.boardQA);
    const state=new GameState({seed:64});
    const cast=size==='mobile'?[5,4,6,7]:[0,1,2,3];
    state.setupGame(cast.map((profileIndex,i)=>({name:['小满','田野','晶晶','巴洛克','岚','米娅','霍克','阿飞'][profileIndex],profileIndex,isAI:i>0})),60000,{mapId:'grand-bay'});
    state.players[0].vehicle=vehicle;state.players[0].selectedDiceCount=count;state.players[0].currentTile=1;
    state.players[0].godType=size==='mobile'?'ANGEL':'EARTH';state.players[0].godTurns=3;
    await page.evaluate(s=>boardQA.restoreGame(s),state.createSnapshot());
    await page.waitForFunction(()=>boardQA.pawnManager.pawns[0].ride && boardQA.pawnManager.pawns.every(p=>p.skin) && boardQA.pawnManager.godAuraMeshes.get(0)?.userData.ready && document.querySelector('#game-container').dataset.harborArt==='ready');
    const clear=await page.evaluate(boardClearance);
    const hudFraction=await page.evaluate(boardHudFraction);
    const target=await page.evaluate(()=>{
      const scene=boardQA.scene3D;
      scene.camera.updateMatrixWorld();
      const p=boardQA.boardBuilder.tilePositions[3].clone().project(scene.camera);
      const x=(1+p.x)*innerWidth/2,y=(1-p.y)*innerHeight/2;
      return {x,y,element:document.elementFromPoint(x,y)?.tagName};
    });
    const inspectable=target.element==='CANVAS';
    if(inspectable){
      if(size==='mobile')await page.touchscreen.tap(target.x,target.y);else await page.mouse.move(target.x,target.y);
    }
    await new Promise(resolve=>setTimeout(resolve,500));
    const info=await page.evaluate(readRide);
    assert.equal(info.attached,state.players[0].godType);
    assert.equal(info.onPawn,true);
    assert.equal(info.modelReady,true);
    assert.equal(info.overflow,0);
    await page.screenshot({path:`${output}/cast-spirits-${size}.png`});
    if(size==='mobile')await page.tap('#btn-roll');else await page.click('#btn-roll');
    await page.waitForFunction(start=>{
      const manager=boardQA.pawnManager;
      const spirit=manager.godAuraMeshes.get(0);
      if(boardQA.gameState.players[0].currentTile===1 || spirit?.parent!==manager.pawns[0].mesh) return false;
      const position=spirit.getWorldPosition(spirit.position.clone());
      return Math.hypot(position.x-start[0],position.z-start[2])>2;
    },{},info.position);
    results[size]={hudFraction,clear,vehicle,target,...info,rolled:true,errors};
    console.log(size,JSON.stringify(results[size]));
    assert.equal(info.clip,'Ride');
    assert.equal(info.wheels,count===2?2:4);
    assert.equal(info.count,count);
    assert.deepEqual(errors,[]);
    if(size==='desktop'){
      assert.ok(hudFraction<=.22,`HUD area ${hudFraction}`);
      assert.ok(clear>=.65,`Center clearance ${clear}`);
    }
    await page.close();
  }
  await writeFile(`${output}/cast-spirits-checks.json`,JSON.stringify(results,null,2)+'\n');
}finally{await browser?.close();await server.close();}
