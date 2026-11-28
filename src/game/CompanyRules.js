import { isRestDay } from './CalendarRules.js';

export const COMPANY_POLICIES = [
  { id: 'EXPANSION', name: '业务扩张', icon: '🚀', cost: 600, description: '提高本周期经营上限，并增加营收转化为分红的比例。' },
  { id: 'DIVIDEND', name: '股东回报', icon: '💰', cost: 500, description: '本周期将更多营收用于股东分红。' },
  { id: 'RESERVE', name: '稳健储备', icon: '🛡️', cost: 350, description: '限制经营亏损，保留更多公司金库。' },
  { id: 'INNOVATION', name: '创新研发', icon: '🧠', cost: 700, description: '结算时为董事长提供点券，并创造额外公司收入。' }
];

export const COMPANY_PERKS = {
  SHOP: { name: '零售渠道', icon: '🛍️', description: '董事长购买卡片和普通道具享受 15% 点券折扣。' },
  INSURANCE: { name: '保险理赔', icon: '🛟', description: '董事长支付地产租金时获得 20% 理赔减免。' },
  TRANSIT: { name: '交通调度', icon: '🚝', description: '董事长每次正常掷骰额外前进 1 步。' },
  BUILD: { name: '营造协同', icon: '🏗️', description: '董事长购买和升级地产享受 15% 现金折扣。' },
  TECH: { name: '技术加速', icon: '💻', description: '董事长研发高级道具加快 1 轮。新增贷款时，借后总额须由其他在局玩家的存款覆盖。' },
  MATERIAL: { name: '材料回收', icon: '⛏️', description: '董事长拆售建筑时回收价值由 50% 提高至 65%。' }
};

export function getChairmanCompany(state, playerId, perk = null) {
  return state.companyManager.companies.find(company => company.chairmanId === playerId && (!perk || company.perk === perk)) || null;
}

export function hasChairmanPerk(state, playerId, perk) {
  return Boolean(getChairmanCompany(state, playerId, perk));
}

export function getCompanyPolicy(company) {
  return COMPANY_POLICIES.find(policy => policy.id === company?.policyId) || null;
}

export function chooseAICompanyPolicy(player, state) {
  const company = state.companyManager.companies
    .filter(entry => entry.chairmanId === player.id && !entry.policyId)
    .sort((a, b) => b.treasury - a.treasury)[0];
  if (!company) return null;
  const preference = {
    ECONOMY: ['DIVIDEND', 'RESERVE', 'EXPANSION'],
    PROPERTY: ['EXPANSION', 'RESERVE', 'DIVIDEND'],
    CARD: ['INNOVATION', 'DIVIDEND', 'RESERVE'],
    ATTACK: ['EXPANSION', 'INNOVATION', 'DIVIDEND']
  }[player.aiStrategy] || ['RESERVE', 'DIVIDEND', 'EXPANSION'];
  const policy = preference.map(id => COMPANY_POLICIES.find(entry => entry.id === id))
    .find(entry => entry && company.treasury >= entry.cost);
  return policy ? { companyId: company.id, policyId: policy.id } : null;
}

function companyService(state, company, player, tripSteps) {
  const { baseFee } = company;
  const wheels = { MOTOR: 2, CAR: 4, ENGINEER: 4 }[player.vehicle] || 0;
  switch (company.kind) {
    case 'TRANSIT':
      return { service: '枢纽通行', basis: '步行半价、两轮标准价、四轮一倍半', subtotal: baseFee * (0.5 + wheels / 4) };
    case 'RETAIL':
      return { service: '百货寄存', basis: '基础柜位 $180，每件随身道具加 $40', subtotal: baseFee / 2 + (player.items?.length || 0) * 40 };
    case 'INSURANCE': {
      let landValue = 0;
      for (const [id, lot] of state.propertyManager.properties) {
        if (lot.owner === player.id) landValue += state.getTile(id).price || 0;
      }
      return { service: '地契保费', basis: '基础保费 $300，加收名下地块原价的 1%', subtotal: baseFee + landValue * 0.01 };
    }
    case 'CONSTRUCTION': {
      let floors = 0;
      for (const lot of state.propertyManager.properties.values()) {
        if (lot.owner === player.id) floors += lot.level;
      }
      return { service: '工程巡检', basis: '基础巡检 $440，名下每级建筑加 $65', subtotal: baseFee + floors * 65 };
    }
    case 'ENERGY':
      return { service: '行程供能', basis: '步行免费，两轮每步 $35，四轮每步 $70', subtotal: wheels / 2 * tripSteps * 35 };
    case 'BANKING':
      return isRestDay(state)
        ? { service: '云账结算', basis: '休息日柜台停业', subtotal: 0 }
        : { service: '云账结算', basis: '基础结算 $390，加收未还贷款的 2%', subtotal: baseFee + (player.loan || 0) * 0.02 };
    default:
      throw new Error(`未知公司业务 ${company.kind}`);
  }
}

export function getCompanyVisitQuote(state, company, player, tripSteps = player.tripSteps || 0) {
  const { service, basis, subtotal } = companyService(state, company, player, tripSteps);
  const exempt = company.chairmanId === player.id;
  const nominal = Math.round(subtotal * state.priceIndex);
  const fee = exempt ? 0 : Math.min(Math.max(0, player.cash), nominal);
  return { fee, service, basis, exempt };
}

export function getChairmanLoanBacking(state, player) {
  if (!state.companyManager?.companies.some(company => company.kind === 'BANKING' && company.chairmanId === player.id)) return null;
  return state.players.reduce((sum, other) => other.id === player.id || other.isBankrupt
    ? sum : sum + Math.max(0, Math.floor(other.deposit || 0)), 0);
}
