// Frozen model parameters for Swanston Autonomous Market (Melbourne CBD)
// Persisted inside simulation_runs.config_json for full auditability

const SIMULATION_CONFIG = {
  storeName: 'Swanston Autonomous Market — Melbourne CBD',
  location: 'Swanston Street & Melbourne Town Hall, Melbourne VIC 3000',
  currency: 'AUD',
  horizonDays: 60,
  openingInventoryBudget: 40000,
  openingCash: 15000,
  leadTimeDays: 1,
  day60ReplenishmentCutoff: true,
  inventoryIssuancePolicy: 'FEFO (First-Expired, First-Out)',

  dayOfWeekLabels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],

  // Foot traffic (customers per day) by weekday vs weekend
  trafficProfile: {
    weekday: { meanCustomers: 122, stdDev: 14, min: 88, max: 162 },
    weekend: { meanCustomers: 96, stdDev: 12, min: 70, max: 130 },
  },

  // Time-slot probability weights & basket size ranges
  timeSlots: {
    weekday: [
      { id: 'MORNING_COMMUTE', label: 'Morning Commute (06:30–10:30)', weight: 0.30, mission: 'Commuter Grab & Go', minLines: 1, maxLines: 3 },
      { id: 'LUNCH_RUSH', label: 'Lunch Rush (11:30–14:30)', weight: 0.38, mission: 'CBD Lunch & Drink', minLines: 2, maxLines: 4 },
      { id: 'EVENING_TOPUP', label: 'Evening Top-Up (17:00–20:30)', weight: 0.22, mission: 'Apartment Top-Up', minLines: 3, maxLines: 6 },
      { id: 'LATE_CONVENIENCE', label: 'Late Convenience (20:30–06:30)', weight: 0.10, mission: 'Late-Night Convenience', minLines: 1, maxLines: 3 },
    ],
    weekend: [
      { id: 'MORNING_COMMUTE', label: 'Morning Commute (06:30–10:30)', weight: 0.16, mission: 'Weekend Coffee & Bakery', minLines: 2, maxLines: 4 },
      { id: 'LUNCH_RUSH', label: 'Lunch Rush (11:30–14:30)', weight: 0.34, mission: 'Midday City Leisure', minLines: 2, maxLines: 5 },
      { id: 'EVENING_TOPUP', label: 'Evening Top-Up (17:00–20:30)', weight: 0.34, mission: 'Weekend Pantry Restock', minLines: 3, maxLines: 7 },
      { id: 'LATE_CONVENIENCE', label: 'Late Convenience (20:30–06:30)', weight: 0.16, mission: 'Late-Night Convenience', minLines: 2, maxLines: 4 },
    ],
  },

  // Demand tier selection weights
  demandTierWeights: {
    staple: 4.8,
    frequent: 2.3,
    occasional: 0.45,
  },

  missionMatchBoost: 3.4,

  // Autonomous Store Brain thresholds & rules
  storeBrain: {
    reorderPointDays: {
      shortPerishable: 1.6, // shelf_life <= 4 days
      mediumPerishable: 2.5, // shelf_life 5-14 days
      longLife: 3.5, // shelf_life > 14 days or non-perishable
    },
    targetCoverDays: {
      shortPerishable: 2.5,
      mediumPerishable: 5.5,
      longLife: 8.0,
    },
    nearExpiryWindowDays: 2, // expiring on d + 1 or d + 2
    slowMovingMinDay: 8, // evaluated after Day 7
    slowMovingTrailingDays: 7,
    slowMovingMaxTrailingUnits: 2,
    slowMovingMinDaysOfCover: 18,
    priorityFormula: 'urgencyScore * grossMarginPerUnit',
    perishableOrderCapFormula: 'max(1, floor(avgDailySales * (shelf_life_days - 1)))',
  },
};

module.exports = {
  SIMULATION_CONFIG,
};
