import { agreedPay, contractPay, jobs, paintCount } from '../../economy.js';
import { paintKits } from '../../paintKits.js';
import { displays, productName, saleSlot } from '../shop/aisles.js';
import { onShelf } from './shopping.js';

const pick = (pool, random) => pool[Math.floor(random() * pool.length)];
const quote = (base, random) => Math.round(base * (0.9 + 0.45 * random()));
const basic = paintKits[0].jars;

// Score individual rows, so the last box sold from a short row matters more
// than a few scattered sales on a big display. Preserve sale order for ties.
export function shortage(vacancies = []) {
  const rows = new Map();
  let best;
  for (const key of vacancies) {
    const { slots, label } = displays.get(key);
    if (!rows.has(slots)) rows.set(slots, { label, missing: [], total: slots.length });
    const row = rows.get(slots);
    row.missing.push(key);
    if (!best || row.missing.length / row.total > best.missing.length / best.total) best = row;
  }
  return best;
}

function refill(row, models, random) {
  const { label, missing, total } = row;
  const count = missing.length;
  const slot = missing[0];
  const pay = quote(jobs.restock.pay + (count - 1) * 5, random);
  const line = count === 1
    ? 'Someone bought the ' + productName(slot, models) + '. Could you take its replacement from checkout to ' + label + '?'
    : (count === total ? 'They cleared a whole section of ' + label + '!' : label + ' is running low.') +
      ' Can you bring the carton from checkout and refill those ' + count + ' spots?';
  return { kind: 'restock', slot, batch: count > 1 ? missing : undefined, pay, line };
}

export function makeRequest({ person, career, models, available, goods, borrowed, delivery }, random = Math.random) {
  if (delivery) return { kind: 'deliver', id: delivery.id, pay: agreedPay(delivery, career.contract),
    line: 'You finished my ' + delivery.model.name + '! Can I take it home?' };
  if (career.job || career.contract) return null;
  if (person.clerk) {
    const row = shortage(career.vacancies);
    if (row) return refill(row, models, random);
  }
  const kits = person.clerk ? [] : models.filter(model => available({ model }));
  const stock = goods.filter(o => saleSlot(o.key) && !o.restock && onShelf(o) && !borrowed(o.key));
  if (kits.length && (!stock.length || random() < 0.75)) {
    const model = pick(kits, random);
    const jar = random() < 0.42 ? pick(basic, random) : null;
    const lead = pick(['I’ve got a kit for my brother’s birthday.', 'This box has been on my shelf for ages.',
      'I love this one, but the tiny parts give me trouble.'], random);
    return { kind: 'build', model, color: jar?.color ?? null, pay: quote(contractPay(model, !!jar), random),
      line: lead + ' Could you build my ' + model.name + (jar ? ' and paint three parts ' + jar.name.toLowerCase() : '') + '?' };
  }
  if (stock.length && (!person.clerk || random() < 0.4)) {
    const { key, kit } = pick(stock, random);
    const display = displays.get(key);
    return { kind: 'find', item: key, slug: kit.slug, pay: quote(jobs.find.pay, random),
      line: 'Could you bring the ' + productName(key, models) + ' from ' + display.label + ' to checkout for me?' };
  }
  if (person.clerk && random() < 0.5) return { kind: 'freight', pay: quote(jobs.freight.pay, random),
    line: 'A delivery just came in. Could you open the carton by the shop’s front door and put the kit on Staff Picks?' };
  return { kind: 'coffee', pay: quote(jobs.coffee.pay, random),
    line: 'Someone’s been up all night building. Could you pour a Rail Coffee and take it to a visitor?' };
}

export function requestPage(person, offer) {
  const deliver = offer.kind === 'deliver';
  return { person, offer, line: offer.line,
    choices: deliver ? ['Hand it over  +$' + offer.pay, 'Give me a minute.'] : ['I’ll do it  +$' + offer.pay, 'Maybe another time.'] };
}

export function buildGoal(entry, order) {
  const { model, kit } = entry;
  const left = model.partIds.length - kit.fitted.length;
  const jar = basic.find(j => j.color === order.color);
  const paint = jar && Math.max(0, 3 - paintCount(entry, order));
  const task = left ? 'Build ' + model.name : 'Join all sections';
  return paint ? (left ? task + ' · ' : '') + 'Paint ' + paint + (paint === 1 ? ' part ' : ' parts ') + jar.name.toLowerCase() : task;
}
