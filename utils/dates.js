// All day boundaries follow Indian Standard Time, whatever the server clock is set to.
const IST = 5.5 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

function dayStart(date = new Date()) {
  const local = date.getTime() + IST;
  return new Date(local - (local % DAY) - IST);
}
const addDays = (date, days) => new Date(date.getTime() + days * DAY);
const todayRange = () => ({ $gte: dayStart(), $lt: addDays(dayStart(), 1) });

// Indian financial year: Q1 is April to June.
function quarterOf(date = new Date()) {
  const local = new Date(date.getTime() + IST);
  const block = Math.floor(local.getUTCMonth() / 3);
  const year = local.getUTCFullYear();
  const fy = block === 0 ? year - 1 : year;
  return {
    key: `${year}-${block}`,
    label: `Q${block === 0 ? 4 : block} FY ${fy}-${String(fy + 1).slice(2)}`,
    start: new Date(Date.UTC(year, block * 3, 1) - IST),
    end: new Date(Date.UTC(year, block * 3 + 3, 1) - IST),
  };
}
function recentQuarters(count = 4) {
  const list = [quarterOf()];
  while (list.length < count) list.push(quarterOf(new Date(list.at(-1).start.getTime() - DAY)));
  return list;
}

module.exports = { DAY, dayStart, addDays, todayRange, quarterOf, recentQuarters };
