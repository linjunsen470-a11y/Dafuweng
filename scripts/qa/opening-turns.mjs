// Fresh lobby games. The Vite-only hook selects a repeatable seed and observes the real controller.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { executablePath } from './browser-path.mjs';

const server = await createServer({
  plugins: [{
    name: 'observe-opening', transform(code, id) {
      if (id.endsWith('/src/main.js')) return code
        .replace('new GameState();', "new GameState({seed: Number(new URLSearchParams(location.search).get('testSeed'))});")
        .replace('new GameController();', 'window.gameQA = new GameController();');
    }
  }],
  server: { host: '127.0.0.1', hmr: false, watch: null }
});
await server.listen();

async function play(browser, mobile, clinic) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(String(err)));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.setDefaultTimeout(90000);
  const width = mobile ? 390 : 1440, height = mobile ? 844 : 900;
  const press = selector => mobile ? page.tap(selector) : page.click(selector);
  const seed = mobile ? 3 : 1;
  try {
    await page.setViewport({ width, height, isMobile: mobile, hasTouch: mobile });
    if (mobile && clinic) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.goto(server.resolvedUrls.local[0] + '?testSeed=' + seed);
    await page.waitForFunction(() => window.gameQA);
    assert.equal(await page.evaluate(() => gameQA.gameEngine.saves.loadAuto().success), false);
    if (clinic) {
      // Hold on the next human's turn so a save/reload can inspect the stay.
      await page.select('#player-count', '2');
      const seats = await page.$$('.player-type-select');
      await seats[1].select('HUMAN');
    }
    await press('#start-game-btn');
    await page.waitForSelector('.onboarding-guide');
    await press('.onboarding-guide [data-skip]');
    await page.waitForFunction(() => gameQA.pawnManager.pawns.every(p => p.skin));
    if (mobile && !clinic) await page.select('#ai-pace', 'skip');
    await page.evaluate(() => {
      const app = gameQA;
      window.trace = { rolls: [], arrivals: [], pickups: [], selfStops: [], transitFrames: 0, doubleFigures: 0, vans: 0, overflow: 0 };
      app.gameEngine.subscribe(e => {
        if (e.type === 'DICE_ROLLED') trace.rolls.push(e.dice);
        if (e.type === 'MOVEMENT_FINISHED') trace.arrivals.push(e.tileId);
        if (e.type === 'CLINIC_PICKUP') trace.pickups.push({ id: e.playerId, cause: e.cause });
        if (e.type === 'OBSTACLE_CONSUMED' || e.hitEntityType === 'BARRIER') trace.selfStops.push(e.playerId);
      });
      const seen = new Set();
      app.scene3D.addUpdatable({ update() {
        trace.overflow = Math.max(trace.overflow, document.documentElement.scrollWidth - innerWidth);
        const van = app.scene3D.scene.getObjectByName('clinic-pickup');
        if (!van) return;
        seen.add(van.uuid); trace.vans = seen.size;
        const rider = van.getObjectByName('clinic-passenger');
        if (!rider.visible) return;
        const pawn = app.pawnManager.pawns[0];
        trace.transitFrames++;
        if (pawn.mesh.visible || pawn.characterMesh.parent !== rider || app.minimapUI.pawnTile(app.gameState.players[0]) !== null) trace.doubleFigures++;
      } });
    });
    if (clinic) {
      // Place a real starter mine. The dice, movement, injury and end-turn path all run normally.
      assert.equal(await page.evaluate(() => gameQA.gameEngine.execute({
        type: 'USE_ITEM', payload: { itemId: 'MINE_ITEM', targetId: 1 }
      }).success), true);
    }
    await press('#btn-roll');
    if (!clinic && seed === 1) {
      await page.waitForSelector('#btn-land-buy', { visible: true });
      await press('#btn-land-buy');
    }
    if (clinic) {
      await page.waitForFunction(() => gameQA.gameState.currentPlayerIndex === 1 && !gameQA.pendingPickup);
    } else {
      await page.waitForFunction(() => gameQA.gameState.round === 2 && gameQA.canOpenPlayerAction());
    }
    const trace = await page.evaluate(() => window.trace);
    assert.equal(trace.overflow, 0);
    if (clinic) {
      assert.deepEqual(trace.pickups, [{ id: 0, cause: '道路地雷' }]);
      assert.equal(trace.vans, mobile ? 0 : 1);
      assert.equal(trace.doubleFigures, 0);
      if (!mobile) assert.ok(trace.transitFrames > 0);
      const patient = () => {
        const pawn = gameQA.pawnManager.pawns[0], p = gameQA.gameState.players[0];
        return { resumeTile: p.currentTile, visual: gameQA.gameState.getTile(pawn.currentTile).type, turns: p.hospitalTurns,
          atlasAtClinic: gameQA.minimapUI.pawnTile(p) === pawn.currentTile,
          onBoard: pawn.mesh.visible && pawn.characterMesh.parent === pawn.mesh, queueEmpty: !gameQA.pendingPickup };
      };
      const before = await page.evaluate(patient);
      assert.deepEqual(before, { resumeTile: 1, visual: 'HOSPITAL', turns: 3, atlasAtClinic: true, onBoard: true, queueEmpty: true });
      await page.reload();
      await page.waitForSelector('#load-auto-save-btn', { visible: true });
      await press('#load-auto-save-btn');
      await page.waitForFunction(() => gameQA.gameState.players.length === 2);
      assert.deepEqual(await page.evaluate(patient), before);
    } else {
      assert.equal(trace.rolls.length, 4);
      assert.deepEqual(trace.selfStops, []);
      assert.deepEqual(trace.pickups, []);
      assert.equal(trace.arrivals.length, 4);
    }
    assert.deepEqual(errors, []);
    console.log(`${width}×${height} ${clinic ? 'clinic + V11 reload' : 'standard opening'} seed=${seed}`, JSON.stringify(trace));
  } catch (err) {
    console.error({ width, clinic, errors, state: await page.evaluate(() => ({
      trace: window.trace, phase: window.gameQA?.gameState.phase, seat: window.gameQA?.gameState.currentPlayerIndex
    })).catch(() => null) });
    throw err;
  } finally { await context.close(); }
}

let browser;
try {
  browser = await puppeteer.launch({ executablePath, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const mobile of [false, true]) {
    await play(browser, mobile, false);
    await play(browser, mobile, true);
  }
} finally { await browser?.close(); await server.close(); }
