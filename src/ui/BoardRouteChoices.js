import * as THREE from 'three';
import { quayRoutes } from '../game/QuayRoutes.js';
import { getRouteChoicePlans } from '../game/RouteDecisionRules.js';

const routeColors = ['#ad482c', '#126e73', '#80528e', '#756123'];

export function boardRouteChoices(state, player, options, remainingSteps) {
  return getRouteChoicePlans(state, player, options, remainingSteps).map((plan, index) => {
    const quay = state.mapId === 'grand-bay' && player.currentTile === 12 && quayRoutes[plan.optionId];
    const entryName = state.getTile(plan.optionId).name;
    let landing = '预计落点';
    if (plan.alternateCount) landing = '再选后可到';
    else if (plan.landingStop) landing = '预计遇阻';
    const via = quay && plan.destinationId !== plan.optionId ? `经${entryName}，` : '';
    return {
      id: plan.optionId,
      number: index + 1,
      label: quay?.name || entryName,
      color: quay?.color || routeColors[index % routeColors.length],
      detail: `${via}${landing} · ${plan.destinationName} · ${plan.landingStop?.label || plan.outcome}`
    };
  });
}

// A camera-facing enamel number matches the button even when two exits have similar bearings.
export function createRouteNumber(number, color) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  ctx.arc(48, 48, 44, 0, Math.PI * 2);
  ctx.fillStyle = '#593d29';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(48, 48, 38, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#fff4cd';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#fff9e9';
  ctx.font = 'bold 56px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), 48, 50);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false, toneMapped: false }));
  badge.name = `route-number-${number}`;
  badge.scale.set(1.24, 1.24, 1);
  badge.position.y = 0.92;
  badge.renderOrder = 27;
  return badge;
}
