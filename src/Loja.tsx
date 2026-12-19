import { useCallback, useEffect, useState } from 'react';
import { Check, Coins, Eye, ShoppingBag, X } from 'lucide-react';
import type { ArenaUser } from './AuthModal';
import { AVATARS, FRAMES, Avatar, normalizeFrameId } from './Perfil';

// MARKYS STORE: grade com filtro por tipo, valor e raridade; item abre
// descrição, valor, visualização e comprar. Inventário dividido por tipo.
// Nenhum item expira. Preços em coins provisórios.
export type StoreItem = {
  id: string; type: 'avatar' | 'moldura' | 'tema' | 'coins'; name: string;
  rarity: 'especial' | 'raro' | 'epico';
  priceCoins: number | null; priceBrl?: number; coins?: number;
  image?: string; equipId?: string; description: string;
};
type LojaData = {
  items: StoreItem[]; owned: string[]; coins: number | null;
  equipped: { avatarId: string; frameId: string | null; themeId: string | null } | null;
};
// Classes de dan: Épico mais caro, Raro intermediário, Especial promocional.
const RARITY_LABEL = { especial: 'Especial', raro: 'Raro', epico: 'Épico' } as const;
const RARITY_ORDER = { especial: 0, raro: 1, epico: 2 } as const;
const TYPE_LABEL = { avatar: 'Avatar', moldura: 'Moldura', tema: 'Tema', coins: 'Coins' } as const;

async function api(path: string, body?: unknown) {
  const response = await fetch(path, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir. Tente de novo.');
  return data;
}

type Props = {
  user: ArenaUser | null;
  mode: 'loja' | 'inventario';
  notify: (message: string) => void;
  onUserChange: (user: ArenaUser) => void;
  onLogin: () => void;
};

export default function Loja({ user, mode, notify, onUserChange, onLogin }: Props) {
  const [data, setData] = useState<LojaData | null>(null);
  const [typeFilter, setTypeFilter] = useState('todos');
  const [rarityFilter, setRarityFilter] = useState('todas');
  const [sort, setSort] = useState('raridade');
  const [selected, setSelected] = useState<StoreItem | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setData(await api('/api/loja') as LojaData); }
    catch (e) { notify(e instanceof Error ? e.message : 'Não foi possível carregar a loja.'); }
  }, [notify]);
  useEffect(() => { void load(); }, [load]);

  if (!data) return <div className="state-card"><ShoppingBag size={55} /><h3>Carregando…</h3></div>;
  const owned = new Set(data.owned);
  const equipped = data.equipped;

  const buy = async (item: StoreItem) => {
    if (!user) { onLogin(); return; }
    setBusy(true);
    try {
      const res = await api('/api/loja/comprar', { itemId: item.id });
      onUserChange({ ...user, coins: res.coins as number });
      notify(`${item.name} é seu pra sempre!`);
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Compra não concluída.');
    } finally { setBusy(false); }
  };

  const equip = async (body: Record<string, unknown>, patch: Partial<ArenaUser>, label: string) => {
    if (!user) { onLogin(); return; }
    setBusy(true);
    try {
      await api('/api/loja/equipar', body);
      onUserChange({ ...user, ...patch });
      notify(label);
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Não foi possível equipar.');
    } finally { setBusy(false); }
  };

  const itemVisual = (item: StoreItem, large = false) => {
    if (item.type === 'avatar' && item.equipId) {
      return <Avatar nickname={user?.nickname ?? 'M'} avatarId={item.equipId}
        frameId={equipped?.frameId ?? null} size={large ? 'lg' : 'md'} />;
    }
    if (item.type === 'moldura' && item.equipId) {
      return <Avatar nickname={user?.nickname ?? 'M'} avatarId={equipped?.avatarId ?? 'padrao'}
        frameId={item.equipId} size={large ? 'lg' : 'md'} />;
    }
    if (item.type === 'tema' && item.equipId) {
      return <span className={`tema-swatch tema-${item.equipId}${large ? ' large' : ''}`} aria-hidden="true" />;
    }
    return <span className="coins-visual"><Coins size={large ? 54 : 36} /></span>;
  };

  const priceLabel = (item: StoreItem) => item.type === 'coins'
    ? `R$ ${(item.priceBrl ?? 0).toFixed(2).replace('.', ',')}`
    : `${item.priceCoins} MC`;

  const isEquipped = (item: StoreItem) => Boolean(equipped && item.equipId && (
    (item.type === 'avatar' && equipped.avatarId === item.equipId)
    || (item.type === 'moldura' && equipped.frameId === item.equipId)
    || (item.type === 'tema' && equipped.themeId === item.equipId)));

  if (mode === 'inventario') {
    const section = (title: string, children: React.ReactNode) => (
      <section className="perfil-block"><h3>{title}</h3>
        <div className="perfil-grid">{children}</div></section>
    );
    const premium = (type: StoreItem['type']) => data.items
      .filter((i) => i.type === type && owned.has(i.id))
      .map((item) => (
        <button key={item.id} type="button" disabled={busy || isEquipped(item)}
          className={isEquipped(item) ? 'perfil-item equipped' : 'perfil-item'}
          onClick={() => void equip({ itemId: item.id },
            item.type === 'avatar' ? { avatarId: item.equipId }
              : item.type === 'moldura' ? { frameId: item.equipId }
                : { themeId: item.equipId },
            `${item.name} equipado!`)}>
          {itemVisual(item)}<span>{item.name}</span>
          {isEquipped(item) && <small><Check size={13} /> Equipado</small>}
        </button>
      ));
    return (
      <div className="perfil">
        {section('Avatares', <>
          {AVATARS.map((avatar) => (
            <button key={avatar.id} type="button" disabled={busy || equipped?.avatarId === avatar.id}
              className={equipped?.avatarId === avatar.id ? 'perfil-item equipped' : 'perfil-item'}
              onClick={() => void equip({ type: 'avatar', equipId: avatar.id },
                { avatarId: avatar.id }, `Avatar ${avatar.name} equipado!`)}>
              <Avatar nickname={user?.nickname ?? 'M'} avatarId={avatar.id}
                frameId={equipped?.frameId ?? null} size="md" />
              <span>{avatar.name}</span>
              {equipped?.avatarId === avatar.id && <small><Check size={13} /> Equipado</small>}
            </button>
          ))}
          {premium('avatar')}
        </>)}
        {section('Molduras', <>
          {FRAMES.map((frame) => (
            <button key={frame.id ?? 'nenhuma'} type="button"
              disabled={busy || normalizeFrameId(equipped?.frameId ?? null) === frame.id}
              className={normalizeFrameId(equipped?.frameId ?? null) === frame.id
                ? 'perfil-item equipped' : 'perfil-item'}
              onClick={() => void equip({ type: 'moldura', equipId: frame.id },
                { frameId: frame.id }, frame.id ? `Moldura ${frame.name} equipada!` : 'Moldura removida.')}>
              <Avatar nickname={user?.nickname ?? 'M'} avatarId={equipped?.avatarId ?? 'padrao'}
                frameId={frame.id} size="md" />
              <span>{frame.name}</span>
              {normalizeFrameId(equipped?.frameId ?? null) === frame.id
                && <small><Check size={13} /> Equipada</small>}
            </button>
          ))}
          {premium('moldura')}
        </>)}
        {section('Temas', <>
          <button type="button" disabled={busy || !equipped?.themeId}
            className={!equipped?.themeId ? 'perfil-item equipped' : 'perfil-item'}
            onClick={() => void equip({ type: 'tema', equipId: null },
              { themeId: null }, 'Tema padrão aplicado.')}>
            <span className="tema-swatch" aria-hidden="true" /><span>Padrão</span>
            {!equipped?.themeId && <small><Check size={13} /> Equipado</small>}
          </button>
          {premium('tema')}
        </>)}
      </div>
    );
  }

  const items = data.items
    .filter((i) => (typeFilter === 'todos' || i.type === typeFilter)
      && (rarityFilter === 'todas' || i.rarity === rarityFilter))
    .sort((a, b) => {
      const price = (i: StoreItem) => i.priceCoins ?? (i.priceBrl ?? 0) * 100;
      if (sort === 'menor') return price(a) - price(b);
      if (sort === 'maior') return price(b) - price(a);
      return RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity] || price(b) - price(a);
    });

  return (
    <div className="perfil">
      <div className="loja-filtros">
        <select aria-label="Filtrar por tipo" value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="todos">Todos os tipos</option>
          <option value="avatar">Avatares</option>
          <option value="moldura">Molduras</option>
          <option value="tema">Temas</option>
          <option value="coins">Pacotes de coins</option>
        </select>
        <select aria-label="Filtrar por classe" value={rarityFilter}
          onChange={(e) => setRarityFilter(e.target.value)}>
          <option value="todas">Todas as classes</option>
          <option value="epico">Épico</option>
          <option value="raro">Raro</option>
          <option value="especial">Especial (promocional)</option>
        </select>
        <select aria-label="Ordenar itens" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="raridade">Raridade</option>
          <option value="menor">Menor valor</option>
          <option value="maior">Maior valor</option>
        </select>
        {data.coins !== null && <span className="loja-saldo"><Coins size={16} /> {data.coins} MC</span>}
      </div>

      <div className="products loja-grade">
        {items.map((item) => (
          <button type="button" className="product loja-item" key={item.id}
            onClick={() => { setSelected(item); setPreview(false); }}>
            <span className="loja-item-visual">{itemVisual(item)}</span>
            <span className={`rarity-seal rarity-${item.rarity}`}>{RARITY_LABEL[item.rarity]}</span>
            <small>{TYPE_LABEL[item.type]}</small>
            <h3>{item.name}</h3>
            <span className="loja-preco">
              {owned.has(item.id) ? 'Seu' : priceLabel(item)}
            </span>
          </button>
        ))}
      </div>

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div role="dialog" aria-modal="true" aria-label={selected.name}
            className="modal loja-modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelected(null)} aria-label="Fechar"><X /></button>
            <div className={preview && selected.type === 'tema' && selected.equipId
              ? `loja-preview tema-${selected.equipId}` : 'loja-preview'}>
              {itemVisual(selected, true)}
              {preview && selected.type !== 'tema' && (
                <span className="loja-preview-note">Como fica em você</span>
              )}
            </div>
            <span className={`rarity-seal rarity-${selected.rarity}`}>{RARITY_LABEL[selected.rarity]}</span>
            <small>{TYPE_LABEL[selected.type]} · não expira</small>
            <h2>{selected.name}</h2>
            <p>{selected.description}</p>
            <p className="loja-preco grande">{priceLabel(selected)}</p>
            <div className="amigo-actions loja-acoes">
              <button className="secondary" onClick={() => setPreview((v) => !v)}>
                <Eye size={16} /> Visualização
              </button>
              {owned.has(selected.id) ? (
                <button className="primary" disabled={busy || isEquipped(selected)}
                  onClick={() => void equip({ itemId: selected.id },
                    selected.type === 'avatar' ? { avatarId: selected.equipId }
                      : selected.type === 'moldura' ? { frameId: selected.equipId }
                        : { themeId: selected.equipId },
                    `${selected.name} equipado!`)}>
                  {isEquipped(selected) ? 'Equipado' : 'Equipar'}
                </button>
              ) : (
                <button className="primary" disabled={busy} onClick={() => void buy(selected)}>
                  <ShoppingBag size={16} /> Comprar
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
