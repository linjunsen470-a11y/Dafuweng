import { finishPossessionDay } from './GodRules.js';
import { createEconomicCycleReport } from './EconomicReportRules.js';

export const DAYS_PER_MONTH = 12;
export const DIVIDEND_DAY = 6;
const REST_INTERVAL = 5;
export const BANK_INTEREST_RATE = 0.03;
const PRICE_BANDS = [
  { growth: 2.4, index: 1.6 },
  { growth: 1.8, index: 1.35 },
  { growth: 1.4, index: 1.15 }
];

export function calendarDate(state) {
  const day = state.calendar?.day ?? 1;
  return { month: Math.ceil(day / DAYS_PER_MONTH), date: (day - 1) % DAYS_PER_MONTH + 1 };
}

export function isRestDay(state) {
  return (state.calendar?.day ?? 1) % REST_INTERVAL === 0;
}

export function daysUntil(state, target) {
  return (target - calendarDate(state).date + DAYS_PER_MONTH) % DAYS_PER_MONTH;
}

function averageWealth(state) {
  // Keep the original number of seats so eliminating a player cannot itself trigger inflation.
  const total = state.players.reduce((sum, player) => sum + (player.isBankrupt ? 0 : state.calculateNetWorth(player)), 0);
  return total / Math.max(1, state.players.length);
}

export function createCalendar(state) {
  return { day: 1, openingWealth: Math.max(1, averageWealth(state)), priceIndex: 1 };
}

export function restoreCalendar(state, saved) {
  if (Number.isSafeInteger(saved?.day) && saved.day > 0 && saved.openingWealth > 0) {
    return { day: saved.day, openingWealth: saved.openingWealth, priceIndex: saved.priceIndex || 1 };
  }
  // V11 did not record which bankrupt seats were skipped in previous rounds.
  const calendar = createCalendar(state);
  calendar.day = Math.max(1, (state.round - 1) * state.players.length + state.currentPlayerIndex + 1);
  return calendar;
}

function settleCalendarDate(state, month, date) {
  const before = state.players.map(({ id, cash, deposit, cardPoints }) => ({ playerId: id, cash, deposit, cardPoints }));
  const interestPayments = [];
  let settlements = [];
  let lottery = null;
  if (date === DIVIDEND_DAY) {
    lottery = state.drawLottery();
    settlements = state.companyManager.settle(state.players, state.rng);
    for (const settlement of settlements) {
      const company = state.companyManager.get(settlement.companyId);
      state.addLog(`🏢 ${company.name} 本月股东分红池 $${settlement.dividendPool.toLocaleString()}。`, 'gold');
      state.pendingDomainEvents.push({ type: 'COMPANY_SETTLED', ...settlement });
    }
  } else {
    for (const player of state.players) {
      if (player.isBankrupt || !player.deposit) continue;
      const amount = Math.round(player.deposit * BANK_INTEREST_RATE);
      player.deposit += amount;
      interestPayments.push({ playerId: player.id, amount });
      state.addLog(`🏦 ${player.name} 收到月末存款利息 $${amount.toLocaleString()}。`, 'gold');
    }
  }
  const period = month;
  const report = createEconomicCycleReport({ state, period, round: state.round, before, lottery, interestPayments, settlements });
  report.month = month;
  report.date = date;
  report.id = `calendar-${month}-${date}`;
  state.economicCycle.lastReport = report;
  state.economicCycle.lastSettlementRound = state.round;
  state.pendingDomainEvents.push({ type: 'ECONOMIC_CYCLE_ENDED', round: state.round, period, report });
}

export function finishCalendarDay(state) {
  const { month, date } = calendarDate(state);
  if (!isRestDay(state)) state.stockMarket.updateMarket();
  if (date === DIVIDEND_DAY || date === DAYS_PER_MONTH) settleCalendarDate(state, month, date);
  finishPossessionDay(state);
  const growth = averageWealth(state) / state.calendar.openingWealth;
  const band = PRICE_BANDS.find(entry => growth >= entry.growth);
  if (band && band.index > state.calendar.priceIndex) {
    state.calendar.priceIndex = band.index;
    state.addLog(`🏙️ 全城财富增长，明日起地价、造价和租金按 ${band.index} 倍结算。`, 'gold');
  }
  state.calendar.day++;
  state.economicCycle.period = calendarDate(state).month;
}
