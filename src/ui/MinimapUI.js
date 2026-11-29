import { ATLAS_WIDTH, ATLAS_HEIGHT, atlasProjection, atlasExitPins, paintMapAtlas } from './MapAtlas.js';
import { routeChoiceColor } from '../game/QuayRoutes.js';
import { isPropertyTile } from '../game/BoardData.js';

export class MinimapUI {
  constructor(scene3D, gameState, pawnTile = player => player.currentTile) {
    this.pawnTile = pawnTile;
    this.scene3D = scene3D;
    this.gameState = gameState;
    this.panel = document.getElementById('minimap-panel');
    this.canvas = document.getElementById('minimap-canvas');
    this.openButton = document.getElementById('btn-open-atlas');
    this.foldButton = document.getElementById('btn-toggle-minimap');
    this.openButton?.addEventListener('click', () => {
      this.setExpanded(true);
      this.foldButton?.focus();
    });
    this.panel?.addEventListener('keydown', event => {
      if (event.key === 'Escape' && this.panel.classList.contains('atlas-open')) {
        event.stopPropagation();
        this.setExpanded(false, true);
      }
    });
    this.ctx = this.canvas?.getContext('2d');
    this.mapDefinition = null;
    this.lastRender = 0;
    this.routeChoices = [];
    this.canvas?.addEventListener('pointerdown', event => this.handlePointer(event));
    this.scene3D.addUpdatable({
      update: () => {
        const now = performance.now();
        if (now - this.lastRender > 180) {
          this.render();
          this.lastRender = now;
        }
      }
    });
  }

  setMap(mapDefinition) {
    this.setExpanded(false);
    this.mapDefinition = mapDefinition;
    if (this.canvas) this.canvas.dataset.nodeCount = String(mapDefinition?.tiles?.length || 0);
    this.routeChoices = [];
    this.tilesById=new Map((mapDefinition?.tiles || []).map(tile=>[tile.id,tile]));
    this.projection = mapDefinition && atlasProjection(mapDefinition);
    const title=this.panel?.querySelector('.minimap-header span');
    if(title)title.textContent=mapDefinition?.name || '地图导航';
    this.backdrop=this.canvas && mapDefinition ? this.drawBackdrop() : null;
    this.render();
  }

  setRouteChoices(tileIds = []) {
    this.routeChoices = [...tileIds];
    this.render();
  }

  toggle() {
    if (this.panel?.classList.contains('atlas-open')) {
      this.setExpanded(false, true);
      return;
    }
    this.panel?.classList.toggle('minimized');
    this.updateFoldLabel();
  }

  setExpanded(expanded, restoreFocus = false) {
    this.panel?.classList.toggle('atlas-open', expanded);
    this.openButton?.setAttribute('aria-expanded', String(expanded));
    this.updateFoldLabel();
    if (restoreFocus) document.getElementById('btn-mobile-tools')?.focus();
  }

  updateFoldLabel() {
    if (!this.foldButton) return;
    const open = this.panel.classList.contains('atlas-open');
    const folded = this.panel.classList.contains('minimized');
    const label = open ? '关闭街区图' : folded ? '展开小地图' : '折叠小地图';
    this.foldButton.textContent = open ? '×' : folded ? '+' : '−';
    this.foldButton.title = label;
    this.foldButton.setAttribute('aria-label', label);
  }

  project(position) {
    return this.projection.project(position);
  }

  unproject(x, y) {
    return this.projection.unproject(x, y);
  }

  handlePointer(event) {
    if (!this.canvas || !this.mapDefinition) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (ATLAS_WIDTH / rect.width);
    const y = (event.clientY - rect.top) * (ATLAS_HEIGHT / rect.height);
    const point = this.unproject(x, y);
    this.scene3D.panToMapPoint(point.x, point.z);
    if (this.panel?.classList.contains('atlas-open')) this.setExpanded(false, true);
  }

  // Cache the printed map. Only ownership, route choices and pawns change during a turn.
  drawBackdrop() {
    const paper = document.createElement('canvas');
    paper.width = this.canvas.width;
    paper.height = this.canvas.height;
    paintMapAtlas(paper, this.mapDefinition, this.projection);
    return paper;
  }

  drawClosedRoutes(ctx) {
    for (const [fromId, allowed] of this.gameState.mapRuntime?.edgeOverrides || []) {
      const from = this.tilesById.get(fromId);
      if (!from) continue;
      const a = this.project(from.position);
      for (const id of from.next) {
        const to = this.tilesById.get(id);
        if (!to || allowed.includes(id)) continue;
        const b = this.project(to.position);
        ctx.save();
        ctx.translate(a.x + (b.x - a.x) * .62, a.y + (b.y - a.y) * .62);
        ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
        ctx.fillStyle = '#873b30';
        ctx.fillRect(-1.8, -4.5, 3.6, 9);
        ctx.fillStyle = '#fff2d4';
        ctx.fillRect(-1, -1.8, 2, 3.6);
        ctx.restore();
      }
    }
  }

  render() {
    if(!this.ctx || !this.backdrop || !this.mapDefinition)return;
    const ctx=this.ctx;
    ctx.drawImage(this.backdrop,0,0);
    ctx.save();
    ctx.scale(this.canvas.width / ATLAS_WIDTH, this.canvas.height / ATLAS_HEIGHT);
    this.drawClosedRoutes(ctx);
    for (const tile of this.mapDefinition.tiles) {
      if (!isPropertyTile(tile)) continue;
      const property = this.gameState.propertyManager?.getProperty(tile.id);
      const owner = this.gameState.players[property?.owner];
      if (!owner) continue;
      const { x, y } = this.project(tile.position);
      ctx.fillStyle = owner.color;
      ctx.fillRect(x - 2.8, y - 2.8, 5.6, 5.6);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#574533';
      ctx.strokeRect(x - 2.8, y - 2.8, 5.6, 5.6);
    }
    const current=this.gameState.currentPlayerIndex;
    const players=this.gameState.players || [];
    [...players.filter(p=>p.id!==current),...players.filter(p=>p.id===current)].forEach(player => {
      if (player.isBankrupt) return;
      const tile = this.tilesById.get(this.pawnTile(player));
      if (!tile) return;
      const point = this.project(tile.position);
      ctx.beginPath();
      ctx.arc(point.x, point.y, player.id === current ? 8 : 5, 0, Math.PI * 2);
      ctx.fillStyle = player.color;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = player.id===current ? 3 : 1.5;
      ctx.stroke();
      if(player.id===current){ctx.beginPath();ctx.arc(point.x,point.y,10,0,Math.PI*2);ctx.strokeStyle='#573c35';ctx.lineWidth=2;ctx.stroke();}
    });
    const from = this.tilesById.get(players[current]?.currentTile);
    if (from && this.routeChoices.length) {
      const options = this.routeChoices.filter(id => this.tilesById.has(id));
      const exits = options.map(id => this.project(this.tilesById.get(id).position));
      const pins = atlasExitPins(this.project(from.position), exits);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 10px sans-serif';
      pins.forEach(({ center, target }, index) => {
        const color = routeChoiceColor(this.mapDefinition.id, from.id, options[index], index);
        ctx.beginPath();
        ctx.moveTo(target.x, target.y);
        ctx.lineTo(center.x, center.y);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(center.x, center.y, 6.2, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = '#fff4ce';
        ctx.stroke();
        ctx.fillStyle = '#fff9ec';
        ctx.fillText(String(index + 1), center.x, center.y + .4);
      });
    }
    ctx.restore();
  }
}
