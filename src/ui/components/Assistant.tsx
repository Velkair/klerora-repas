// Fenêtre de l'assistant : conversation, propositions de recettes et actions en un geste.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../../data/store';
import * as A from '../../services/actions';
import { ask, EXAMPLES, type AssistantAction, type AssistantMemory, type AssistantReply } from '../../services/assistant';
import { monday, today } from '../../services/dates';
import { buildList, listTotals } from '../../services/shopping';
import { close, go, useOverlay } from '../nav';
import { Icon } from './Icon';
import { RecipeLine } from './recipe';
import { Sheet, toast } from './ui';

type Msg = { me: boolean; text: string; reply?: AssistantReply; done?: Set<number> };

export function AssistantSheet() {
  const ov = useOverlay();
  const d = useData();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const mem = useRef<AssistantMemory>({});
  const end = useRef<HTMLDivElement>(null);
  const week = monday(today());
  const shop = useMemo(() => listTotals(buildList({ week, plan: d.plan, recipes: d.recipeMap, ings: d.ings, stock: d.stock, checks: d.shopChecks, manual: d.shopManual, prices: d.prices, enseigne: d.settings.enseigne })), [d.version]);

  const send = (text: string) => {
    if (!text.trim()) return;
    const reply = ask(text, { ctx: d.ctx, stock: d.stock, shopCount: shop.count, shopTotal: shop.total }, mem.current);
    if (reply.focus) mem.current.focus = reply.focus;
    setMsgs((m) => [...m, { me: true, text }, { me: false, text: reply.text, reply, done: new Set() }]);
    setInput('');
  };

  useEffect(() => {
    if (ov.assistant?.prompt) send(ov.assistant.prompt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ov.assistant?.prompt]);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs.length]);

  if (!ov.assistant) return null;

  const run = async (msgIndex: number, i: number, a: AssistantAction) => {
    switch (a.kind) {
      case 'replace':
        await A.setMeal(a.date, a.slot, a.recipeId);
        toast('Repas remplacé · courses et budget recalculés');
        break;
      case 'applyPlan':
        await A.applyEntries(a.entries);
        toast(`${a.entries.length} repas planifiés`);
        break;
      case 'navigate':
        close('assistant');
        go(a.to as never);
        return;
      case 'addShop':
        await A.addManual(week, a.name, 'autres');
        toast('Ajouté à la liste');
        break;
      case 'dislike':
        await A.rate(a.recipeId, { disliked: true, fav: false });
        toast('Ne sera plus proposé');
        break;
    }
    setMsgs((m) => m.map((x, k) => (k === msgIndex ? { ...x, done: new Set([...(x.done ?? []), i]) } : x)));
  };

  return (
    <Sheet title="Assistant" onClose={() => close('assistant')} z={55}>
      <div className="chat">
        <div className="bubble bot">Bonjour ! Je connais votre planning, vos stocks et vos allergies. Que veux-tu faire ?</div>
        {msgs.length === 0 && (
          <div className="pick">
            {EXAMPLES.map((e) => <button key={e} onClick={() => send(e)}>{e}</button>)}
          </div>
        )}
        {msgs.map((m, k) => (
          <div key={k} style={{ display: 'grid', gap: 8 }}>
            <div className={`bubble ${m.me ? 'me' : 'bot'}`}>{m.text}</div>
            {m.reply?.recipes && m.reply.recipes.length > 0 && !m.reply.actions?.some((a) => a.kind === 'replace') && (
              <div className="card list">{m.reply.recipes.slice(0, 14).map((r, i) => <RecipeLine key={`${r.id}-${i}`} recipe={r} />)}</div>
            )}
            {m.reply?.actions && m.reply.actions.length > 0 && (
              <div className="card list">
                {m.reply.actions.map((a, i) => {
                  const r = a.kind === 'replace' ? d.recipeMap.get(a.recipeId) : undefined;
                  const done = m.done?.has(i);
                  return r ? (
                    <RecipeLine key={i} recipe={r} onClick={() => !done && run(k, i, a)} right={<span className={`mini ${done ? '' : 'accent'}`}>{done ? 'Fait ✓' : 'Choisir'}</span>} />
                  ) : (
                    <button key={i} className="list-btn" disabled={done} onClick={() => run(k, i, a)}>
                      <span className="grow" style={{ fontWeight: 600, color: 'var(--accent)' }}>{a.label}</span>
                      {done ? <span className="small muted">Fait ✓</span> : <Icon name="chevronR" size={18} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input className="input grow" placeholder="Écris ta demande…" value={input} onChange={(e) => setInput(e.target.value)} enterKeyHint="send" />
        <button className="btn" style={{ width: 52, padding: 0 }} aria-label="Envoyer" disabled={!input.trim()}><Icon name="send" /></button>
      </form>
      <p className="small muted" style={{ marginTop: 8 }}>L’assistant fonctionne sur le téléphone, sans connexion et gratuitement. Il ne propose jamais un ingrédient interdit par votre profil.</p>
    </Sheet>
  );
}
