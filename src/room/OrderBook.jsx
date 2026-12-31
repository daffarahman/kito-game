import React, { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { models } from '../../models/index.js';
import { agreedPay, furniture, jobPay, jobs, kitPrice, paintCount, photoPay, product, readyToDeliver, salePrice, stored } from '../economy.js';
import { paintKits, setPrice } from '../paintKits.js';
import { kitBlue, kitInfo } from '../kitCover.js';
import { readProgress } from '../workbench/kit.js';
import './orderBook.css';

const titles = {
  kits: 'Model kits', furniture: 'Furniture', paints: 'Paint sets',
  builds: 'My builds',
};
const checkout = ['kits', 'furniture', 'paints'];

function Kits({ career, actions, available }) {
  return <>
    <p>Each kit arrives on the cutting mat as a new build.</p>
    <div className="order-kits">{models.map(model =>
      <button key={model.slug} disabled={!available({ model }) || career.cash < kitPrice(model)}
        onClick={() => actions.buy(model)}>
        <img src={model.cover} alt="" />
        <strong>{model.name}</strong>
        <small>{model.partIds.length} parts <b>{!available({ model }) ? 'Offline' : 'Buy $' + kitPrice(model)}</b></small>
      </button>)}</div>
  </>;
}

function Paints({ career, actions }) {
  return <>
    <p>Extra jars open beside your paint box.</p>
    {paintKits.map(kit => {
      const owned = career.colors.includes(kit.id);
      const spare = career.spares?.includes(kit.id);
      return <div key={kit.id} className="order-line">
        <div><strong>{kit.name}</strong>
          <span className="order-colors" role="img" aria-label={kit.jars.map(jar => jar.name).join(', ')}>
            {kit.jars.map(jar => <span key={jar.color} style={{ backgroundColor: jar.color }} />)}
          </span>
        </div>
        <button disabled={spare || career.cash < setPrice} onClick={() => actions.paint(kit)}>
          {spare ? 'Both owned' : (owned ? 'Buy extra $' : 'Buy $') + setPrice}</button>
      </div>;
    })}
  </>;
}

function ItemIcon({ item }) {
  const i = furniture.indexOf(item);
  const rows = Math.ceil(furniture.length / 4);
  return <span className="order-preview" aria-hidden="true" style={{
    backgroundSize: '400% ' + rows * 100 + '%',
    backgroundPosition: (i % 4) * 100 / 3 + '% ' + Math.floor(i / 4) * 100 / (rows - 1) + '%',
  }} />;
}

function Furniture({ career: c, actions }) {
  const [selling, setSelling] = useState(null);
  return <>
    {c.delivery ? <div className="order-line"><div>
      <strong>{product(c.delivery).name} delivered</strong><small>Open the carton by the cutting mat.</small></div>
      <button onClick={actions.recall}>Return box</button><button onClick={actions.store}>Store</button></div>
      : <p>Unpack your order by the cutting mat. Pack up furniture to sell it here or get free redelivery.</p>}
    {furniture.toSorted((a, b) => a.cost - b.cost).map(f => {
      const count = c.owned.filter(id => id === f.id).length;
      const packed = stored(c, f.id) > 0;
      const max = count >= f.slots.length;
      return <div className="order-line" key={f.id}>
        <ItemIcon item={f} />
        <div><strong>{f.name}{count > 0 && ' × ' + count}</strong><small>{f.detail}</small></div>
        <div className="order-options">
          {packed && c.delivery !== f.id && <button disabled={!!c.delivery} onClick={() => actions.order(f)}>Redeliver</button>}
          {(!packed || !max || c.delivery === f.id) &&
            <button disabled={!!c.delivery || max || c.cash < f.cost} onClick={() => actions.order(f, true)}>
              {c.delivery === f.id ? 'Delivered' : max ? 'Placed' : 'Buy $' + f.cost}</button>}
          {packed && c.delivery !== f.id && <button onClick={() => {
            if (selling !== f.id) return setSelling(f.id);
            actions.sellPacked(f.id);
            setSelling(null);
          }}>{selling === f.id ? 'Confirm sale' : 'Sell $' + Math.floor(f.cost / 2)}</button>}
        </div>
      </div>;
    })}
  </>;
}

function KitBox({ model }) {
  const { title, parts } = kitInfo(model);
  return <div className="client-box" aria-hidden="true" style={{ color: kitBlue }}>
    <div key={model.slug} className="carton">
      <div className="carton-lid">
        <span>{title}<span>{parts}</span></span>
        <img src={model.cover} alt="" draggable="false" />
      </div>
      <div className="carton-edge">{title}</div>
    </div>
  </div>;
}

function CurrentBuild({ entry, order, actions }) {
  const [returning, setReturning] = useState(false);
  const { model, kit } = entry;
  const ready = readyToDeliver(entry, order);
  const jar = paintKits[0].jars.find(j => j.color === order.color);
  return <div className="client-build">
    <KitBox model={model} />
    <div>
      <div className="client-heading">
        <h3>{model.name}</h3>
        <small>{order.name} · <b>+${agreedPay(entry, order)}</b> on delivery</small>
        <small>{kit.fitted.length} of {model.partIds.length} parts fitted</small>
        {jar && <small>{Math.min(paintCount(entry, order), 3)} of 3 parts painted {jar.name} from Basic colors</small>}
        {!ready && kit.fitted.length === model.partIds.length && !readProgress(model, kit).completed &&
          <small>Join the remaining sections.</small>}
      </div>
      {ready && <div className="order-line"><div>Ready for pickup</div>
        <button onClick={() => actions.sell(entry)}>Deliver +${agreedPay(entry, order)}</button></div>}
      <div className="order-line"><div>Customer’s kit</div>
        <button onClick={() => actions.collect(entry)}>To bench</button></div>
      <div className="order-line"><div>Return unpaid</div><button onClick={() =>
        returning ? actions.cancel() : setReturning(true)}>{returning ? 'Confirm return' : 'Cancel job'}</button></div>
    </div>
  </div>;
}

function Builds({ game, actions }) {
  const [confirm, setConfirm] = useState(null);
  const { contract, job } = game.career;
  const client = game.collection.find(e => e.id === contract?.id);
  return <>
    {job && <div className="order-line current-job"><div>
      <strong>{jobs[job.kind].name} · <b>+${jobPay(job)}</b></strong>
      <small>{actions.goal}</small>
      </div><button onClick={() => actions.job(null)}>Cancel job</button>
    </div>}
    {client && <CurrentBuild entry={client} order={contract} actions={actions} />}
    <p>Sell finished models or keep them on display. A tripod photo for Scale Monthly earns ${photoPay} per build.</p>
    {!game.collection.length && <p>Buy a kit at checkout or build one for a visitor.</p>}
    {game.collection.map(e => {
      if (e === client) return null;
      return <div key={e.id} className="order-line">
        <div><strong>{e.name || e.model.name} #{e.number}</strong>
          <small>{e.kit.fitted.length + ' of ' + e.model.partIds.length + ' fitted'}
            {game.career.photos.includes(e.id) && ', published'}</small></div>
        <button onClick={() => actions.collect(e)}>To bench</button>
        {readProgress(e.model,e.kit).completed && <button onClick={() =>
          confirm === e.id ? actions.sell(e) : setConfirm(e.id)}>
          {confirm === e.id ? 'Confirm sale' : 'Sell $' + salePrice(e.model)}</button>}
      </div>;
    })}
  </>;
}

export default function OrderBook({ page, setPage, game, actions, available, children }) {
  const ref = useRef();
  const props = { career: game.career, game, actions, available };
  const tabs = checkout.includes(page) ? checkout : [];
  const title = tabs.length ? 'Checkout' : titles[page];
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useLayoutEffect(() => { ref.current.querySelector('section').scrollTop = 0; }, [page]);
  return <dialog ref={ref} className="order-book" aria-labelledby="order-title"
    onCancel={e => { e.preventDefault(); setPage(null); }}>
    <header><h2 id="order-title">{title}</h2>
      <b>${game.career.cash}</b>
      <button aria-label="Close" onClick={() => setPage(null)}><X /></button>
    </header>
    {tabs.length > 0 && <nav>{tabs.map(id =>
      <button key={id} aria-pressed={id === page} onClick={() => setPage(id)}>{titles[id]}</button>)}</nav>}
    <section>
      {page === 'kits' && <Kits {...props} />}
      {page === 'paints' && <Paints {...props} />}
      {page === 'furniture' && <Furniture {...props} />}
      {page === 'builds' && <Builds {...props} />}
    </section>
    {children}
  </dialog>;
}
