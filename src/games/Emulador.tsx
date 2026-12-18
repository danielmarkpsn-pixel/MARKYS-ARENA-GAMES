import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft, ChevronRight, Cpu, Download, FolderOpen, Gamepad2, Heart,
  LayoutGrid, Library, List, LoaderCircle, Maximize, Play, RotateCcw,
  Save, Search, TriangleAlert, X,
} from 'lucide-react';
import GameHud from './GameHud';
import {
  CONTROL_ACTIONS, EMULATOR_FILE_MESSAGE, EMULATOR_READY_MESSAGE,
  buildEmulatorHtml, checkBiosFile, checkRomFile, coreForFile,
  defaultControlMapping, defaultGamepadMapping, displayNameOf, emulatorKeyName,
  extensionsLabel, favoriteKeyForLibrary, favoriteKeyForLocal, formatBytes,
  gameIdFor, gamepadButtonName, libraryFolder, matchesSearch, parentSetFor, pickAutoBios,
  sanitizeControlMapping, sanitizeFavorites, sanitizeGamepadMapping, systemById,
  toggleFavorite,
  type ControlMapping, type EmulatorSystemId, type GamepadMapping, type LibraryKind,
} from './emuladorConfig';

// Emulador (Arcade MAME/FBNeo + Retrô) — tela de biblioteca limpa, na
// estrutura da referência de dan (DuckStation Library): cabeçalho com
// busca e visões (carrossel/grade/lista), jogo selecionado em destaque,
// botões laterais em menu selecionável (ROMS, BIOS, CONTROLES, FAVORITOS)
// abrindo painel à direita. Os requisitos do sistema moram só nos
// Detalhes do catálogo — nada de painel disso aqui.
// ROM sempre arquivo local COM NOME+EXTENSÃO entregue ao iframe do player
// (EmulatorJS via CDN oficial): blob URL sem nome fazia o core não executar.
// Admin (dan): biblioteca é a pasta exclusiva dele no R2 privado
// (<pasta>/ROMS|BIOS|SAVES|COVERS), capa de COVERS no card, BIOS da pasta
// carrega AUTOMÁTICA ao abrir o jogo. Jogador comum não vê biblioteca:
// coloca a ROM do aparelho e, se quiser, a BIOS local opcional no menu.
// Favoritos e controles (teclado + USB/Bluetooth) salvos neste aparelho.
type LibraryEntry = {
  name: string; size: number; kind: LibraryKind; path: string; legacy?: boolean;
  cover?: LibraryEntry | null;
};
type Library = { roms: LibraryEntry[]; bios: LibraryEntry[]; saves: LibraryEntry[]; covers: LibraryEntry[] };
type Panel = 'roms' | 'bios' | 'controles' | 'favoritos' | null;
type View = 'carrossel' | 'grade' | 'lista';

const controlsKey = (systemId: string) => 'arena-emulador-controles-' + systemId;
const gamepadKey = (systemId: string) => 'arena-emulador-gamepad-' + systemId;
const favoritesKey = (systemId: string) => 'arena-emulador-favoritos-' + systemId;
function loadJson(key: string): unknown {
  try { const raw = window.localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
  catch { return null; }
}
function saveJson(key: string, value: unknown) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* sessão */ }
}

export default function Emulador({ onBack, isAdmin = false, systemId = 'arcade' }: {
  onBack: () => void; isAdmin?: boolean; systemId?: EmulatorSystemId;
}) {
  const system = systemById(systemId);
  const [core, setCore] = useState(system.cores[0].id);
  const [rom, setRom] = useState<{ name: string; fileName: string; size: number; file: File; favKey: string } | null>(null);
  const [bios, setBios] = useState<{ name: string; file: File; auto: boolean } | null>(null);
  const [parent, setParent] = useState<{ name: string; file: File } | null>(null);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [notice, setNotice] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [loadDiag, setLoadDiag] = useState('');
  const [session, setSession] = useState(0);
  const [library, setLibrary] = useState<Library | null>(null);
  const [libraryError, setLibraryError] = useState('');
  const [loadingFile, setLoadingFile] = useState('');
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [panel, setPanel] = useState<Panel>(null);
  const [view, setView] = useState<View>('carrossel');
  const [query, setQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selected, setSelected] = useState(0);
  const [favorites, setFavorites] = useState<string[]>(() => sanitizeFavorites(loadJson(favoritesKey(system.id))));
  const [controls, setControls] = useState<ControlMapping>(() => sanitizeControlMapping(loadJson(controlsKey(system.id))));
  const [gamepadControls, setGamepadControls] = useState<GamepadMapping>(() => sanitizeGamepadMapping(loadJson(gamepadKey(system.id))));
  const [remapping, setRemapping] = useState<number | null>(null);
  const [remappingPad, setRemappingPad] = useState<number | null>(null);
  const [padInfo, setPadInfo] = useState<{ id: string; mapping: string; pressed: number[]; axes: number[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const biosRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // Arquivos atuais pro handshake com o iframe (refs: o pedido do iframe
  // chega fora do ciclo de render e precisa do File mais recente).
  const romFileRef = useRef<File | null>(null);
  const biosFileRef = useRef<File | null>(null);
  const parentFileRef = useRef<File | null>(null);
  const coreRef = useRef(core);
  coreRef.current = core;
  const coverUrlsRef = useRef<string[]>([]);
  const libraryRef = useRef<Library | null>(null);
  libraryRef.current = library;

  useEffect(() => () => {
    coverUrlsRef.current.forEach(u => URL.revokeObjectURL(u));
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const data = event.data as { type?: string; action?: string } | null;
      // Iframe do player pronto: entrega o File da ROM (e da BIOS) com
      // nome+extensão exatos. Sem isso o core recebe conteúdo sem nome.
      if (data?.type === EMULATOR_READY_MESSAGE && romFileRef.current) {
        // ArrayBuffer, nunca File: File quebra o EmulatorJS (split em
        // downloadGameFile). O iframe cria o blob e o nome exato vai no
        // EJS_gameName/EJS_externalFiles do HTML gerado.
        const rom = romFileRef.current;
        const biosFile = biosFileRef.current;
        const parentFile = parentFileRef.current;
        void (async () => {
          const gameData = await rom.arrayBuffer();
          const biosData = biosFile ? await biosFile.arrayBuffer() : undefined;
          const parentData = parentFile ? await parentFile.arrayBuffer() : undefined;
          frameRef.current?.contentWindow?.postMessage({
            type: EMULATOR_FILE_MESSAGE, gameData, biosData, parentData,
          }, window.location.origin);
        })();
      }
      if (data?.type === 'arena-emulador-erro') {
        const d = data as { message?: string; stage?: string; diag?: string };
        setLoadDiag([d.diag, d.stage ? 'etapa: ' + d.stage : '', d.message].filter(Boolean).join(' · '));
        setLoadError(true);
      }
      if (data?.type === 'arena-emulador-state-ok') {
        setNotice(data.action === 'arena-emulador-save' ? 'Estado salvo neste aparelho.' : 'Estado carregado.');
      }
      if (data?.type === 'arena-emulador-state-missing') {
        setNotice('Não achei o botão de estado na barra do emulador — use Salvar/Carregar na barra inferior dele.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Remapeamento de teclado: próxima tecla vira a tecla da ação.
  useEffect(() => {
    if (remapping === null) return;
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      if (event.key !== 'Escape') {
        const next = { ...controls, [remapping]: emulatorKeyName(event.key) };
        setControls(next);
        saveJson(controlsKey(system.id), next);
        setNotice('Tecla salva neste aparelho. Vale ao (re)abrir o jogo.');
      }
      setRemapping(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [remapping, controls, system.id]);

  // Controle USB/Bluetooth: enquanto o painel CONTROLES está aberto, lê o
  // Gamepad API (teste ao vivo) e captura o botão apertado pro remapeamento.
  useEffect(() => {
    if (panel !== 'controles') return;
    let raf = 0;
    let lastPressed: number[] = [];
    const tick = () => {
      const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
      const pad = pads.find(p => p && p.connected) ?? null;
      if (pad) {
        const pressed = pad.buttons.map((b, i) => (b.pressed ? i : -1)).filter(i => i >= 0);
        setPadInfo({ id: pad.id, mapping: pad.mapping || 'sem padrão', pressed, axes: Array.from(pad.axes) });
        if (remappingPad !== null) {
          const fresh = pressed.find(i => !lastPressed.includes(i));
          if (fresh !== undefined) {
            const next = { ...gamepadControls, [remappingPad]: gamepadButtonName(fresh) };
            setGamepadControls(next);
            saveJson(gamepadKey(system.id), next);
            setNotice('Botão do controle salvo neste aparelho. Vale ao (re)abrir o jogo.');
            setRemappingPad(null);
          }
        }
        lastPressed = pressed;
      } else {
        setPadInfo(null);
        lastPressed = [];
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [panel, remappingPad, gamepadControls, system.id]);

  const fetchLibraryFile = useCallback(async (entry: LibraryEntry): Promise<Blob> => {
    const res = await fetch('/api/emulador/arquivo?system=' + encodeURIComponent(system.id)
      + '&path=' + encodeURIComponent(entry.path));
    if (!res.ok) throw new Error('Não foi possível baixar da sua pasta privada.');
    return res.blob();
  }, [system.id]);

  // Biblioteca privada: só admin busca; jogador comum nem sabe dela.
  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    fetch('/api/emulador/roms?system=' + encodeURIComponent(system.id))
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Não foi possível listar a biblioteca.');
        return data as Library;
      })
      .then(data => { if (alive) setLibrary(data); })
      .catch(err => { if (alive) setLibraryError(err instanceof Error ? err.message : 'Não foi possível listar a biblioteca.'); });
    return () => { alive = false; };
  }, [isAdmin, system.id]);

  // Capas da pasta COVERS viram blob local pro card do jogo. Biblioteca
  // grande (centenas de ROMs): busca com concorrência limitada, sem
  // disparar centenas de downloads de capa de uma vez.
  useEffect(() => {
    if (!library) return;
    let alive = true;
    const withCover = library.roms.filter(r => r.cover);
    let next = 0;
    const worker = async () => {
      while (alive && next < withCover.length) {
        const romEntry = withCover[next++];
        try {
          const blob = await fetchLibraryFile(romEntry.cover as LibraryEntry);
          const url = URL.createObjectURL(blob);
          coverUrlsRef.current.push(url);
          if (alive) setCoverUrls(prev => ({ ...prev, [romEntry.path]: url }));
        } catch { /* capa é enfeite: sem ela o card segue sem imagem */ }
      }
    };
    void Promise.all(Array.from({ length: Math.min(6, withCover.length) }, worker));
    return () => { alive = false; };
  }, [library, fetchLibraryFile]);

  // File com nome exato (a BIOS precisa chegar ao core como "neogeo.zip",
  // "scph5501.bin"... — blob sem nome não é reconhecido).
  const asNamedFile = (name: string, blob: Blob): File =>
    blob instanceof File && blob.name === name ? blob : new File([blob], name, { type: blob.type });
  const setBiosFile = (name: string, blob: Blob, auto: boolean) => {
    const file = asNamedFile(name, blob);
    biosFileRef.current = file;
    setBios({ name, file, auto });
  };

  // Abre o jogo. BIOS: a já escolhida (local) fica; sem ela, admin pega a
  // BIOS automática da pasta BIOS do sistema, sem pedir nada.
  const startRom = async (fileName: string, size: number, blob: Blob, favKey: string) => {
    const check = checkRomFile(fileName, size, system.id);
    if (!check.ok) { setError(check.error); return; }
    if (isAdmin && !biosFileRef.current) {
      const auto = libraryRef.current ? pickAutoBios(system, libraryRef.current.bios) : null;
      if (auto) {
        try { setBiosFile(auto.name, await fetchLibraryFile(auto), true); }
        catch { setNotice('Não consegui carregar a BIOS automática da pasta — o jogo abre sem ela.'); }
      }
    }
    // Clone split (ex.: kf2k2mp2) precisa da ROM pai ao lado: busca
    // automática na biblioteca; sem pai, avisa em vez de cair no menu
    // do RetroArch sem explicação.
    parentFileRef.current = null; setParent(null);
    const parentSet = system.id === 'arcade' ? parentSetFor(fileName) : null;
    if (parentSet) {
      const entry = libraryRef.current?.roms.find(r => r.name.toLowerCase() === parentSet + '.zip');
      if (entry) {
        try {
          const parentFile = asNamedFile(entry.name, await fetchLibraryFile(entry));
          parentFileRef.current = parentFile;
          setParent({ name: entry.name, file: parentFile });
        } catch { setNotice('Não consegui carregar a ROM pai ' + parentSet + '.zip — este clone não abre sem ela.'); }
      } else {
        setNotice('Este jogo é clone e precisa da ROM pai ' + parentSet + '.zip na pasta MAME/ROMS pra abrir.');
      }
    }
    const file = asNamedFile(fileName, blob);
    romFileRef.current = file;
    setError('');
    setWarning(check.warning ?? '');
    setLoadError(false);
    // Extensão inequívoca dita o core (.sms/.gg → segaMS); .zip preserva a
    // escolha FBNeo ⇄ MAME 2003 feita no painel.
    setCore(coreForFile(system, fileName, coreRef.current));
    setRom({ name: check.gameName, fileName, size, file, favKey });
    setPanel(null);
    setSession(s => s + 1);
  };
  const pickFile = (file: File | undefined) => {
    if (file) void startRom(file.name, file.size, file, favoriteKeyForLocal(displayNameOf(file.name)));
  };
  const pickBios = (file: File | undefined) => {
    if (!file) return;
    const check = checkBiosFile(file.name, file.size);
    if (!check.ok) { setError(check.error); return; }
    setError('');
    setBiosFile(file.name, file, false);
    if (rom) setSession(s => s + 1);
  };

  const playFromLibrary = async (entry: LibraryEntry) => {
    setLoadingFile(entry.path);
    setError('');
    try {
      const blob = await fetchLibraryFile(entry);
      await startRom(entry.name, blob.size, blob, favoriteKeyForLibrary(entry.path));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível baixar da sua pasta privada.');
    } finally { setLoadingFile(''); }
  };
  const downloadSave = async (entry: LibraryEntry) => {
    setLoadingFile(entry.path);
    try {
      const blob = await fetchLibraryFile(entry);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = entry.name; a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível baixar da sua pasta privada.');
    } finally { setLoadingFile(''); }
  };

  const closeRom = () => {
    romFileRef.current = null;
    setRom(null);
    setWarning('');
    setLoadError(false);
    if (fileRef.current) fileRef.current.value = '';
  };
  const fullscreen = () => {
    (stageRef.current ?? frameRef.current)?.requestFullscreen?.().catch(() => {});
  };
  const stateAction = (type: 'arena-emulador-save' | 'arena-emulador-load') => {
    frameRef.current?.contentWindow?.postMessage({ type }, '*');
  };
  const toggleFav = (key: string) => {
    const next = toggleFavorite(favorites, key);
    setFavorites(next);
    saveJson(favoritesKey(system.id), next);
  };
  const resetControls = () => {
    setControls(defaultControlMapping());
    setGamepadControls(defaultGamepadMapping());
    try {
      window.localStorage.removeItem(controlsKey(system.id));
      window.localStorage.removeItem(gamepadKey(system.id));
    } catch { /* sessão */ }
    setNotice('Controles restaurados pro padrão. Vale ao (re)abrir o jogo.');
  };

  const games = useMemo(() => (library?.roms ?? []).filter(entry =>
    matchesSearch(displayNameOf(entry.name) + ' ' + entry.name, query)
    && (!onlyFavorites || favorites.includes(favoriteKeyForLibrary(entry.path)))),
  [library, query, onlyFavorites, favorites]);
  useEffect(() => { setSelected(0); }, [query, onlyFavorites, view]);
  const selectedGame = games[Math.min(selected, Math.max(games.length - 1, 0))] ?? null;
  const autoBios = library ? pickAutoBios(system, library.bios) : null;
  const coreLabel = system.cores.find(c => c.id === core)?.label ?? core;

  const coverOf = (entry: LibraryEntry, big = false) => coverUrls[entry.path]
    ? <img src={coverUrls[entry.path]} alt={`Capa de ${displayNameOf(entry.name)}`} draggable={false} />
    : (
      <span className={big ? 'emu-cover-fallback big' : 'emu-cover-fallback'} aria-hidden="true">
        <b>{displayNameOf(entry.name).split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()}</b>
        <small>{displayNameOf(entry.name)}</small>
      </span>
    );

  const favButton = (key: string, label: string) => (
    <button type="button" className={favorites.includes(key) ? 'emu-fav active' : 'emu-fav'}
      aria-pressed={favorites.includes(key)}
      aria-label={(favorites.includes(key) ? 'Remover dos favoritos: ' : 'Favoritar: ') + label}
      title={favorites.includes(key) ? 'Remover dos favoritos' : 'Favoritar'}
      onClick={e => { e.stopPropagation(); toggleFav(key); }}>
      <Heart size={17} fill={favorites.includes(key) ? '#d9b66d' : 'none'} />
    </button>
  );

  const railButton = (id: Exclude<Panel, null>, icon: React.ReactNode, label: string) => (
    <button type="button" className={panel === id ? 'emu-rail-btn active' : 'emu-rail-btn'}
      aria-pressed={panel === id} aria-expanded={panel === id}
      onClick={() => setPanel(p => (p === id ? null : id))}>
      {icon}<span>{label}</span>
    </button>
  );

  const panelBody = () => {
    if (panel === 'roms') return (
      <>
        <button type="button" className="primary emu-panel-main" disabled={!system.playable}
          onClick={() => fileRef.current?.click()}>
          <FolderOpen size={17} /> Colocar jogo do aparelho
        </button>
        <p className="emu-panel-note">Recomendado: {extensionsLabel(system)} — sem limitador. Roda no seu navegador, sem upload.</p>
        {system.cores.length > 1 && (
          <>
            <h5>Core</h5>
            <div className="emu-core-row">
              {system.cores.map(c => (
                <button key={c.id} type="button" title={c.hint}
                  className={core === c.id ? 'emu-chip active' : 'emu-chip'} aria-pressed={core === c.id}
                  onClick={() => { setCore(c.id); setLoadError(false); if (rom) setSession(s => s + 1); }}>
                  {c.label}
                </button>
              ))}
            </div>
          </>
        )}
        {isAdmin && (
          <>
            <h5>Minha pasta — {system.folder}/ROMS</h5>
            {system.folderNote && <p className="emu-panel-note">{system.folderNote}</p>}
            {!library && !libraryError && <p className="emu-panel-note">Carregando…</p>}
            {library && library.roms.length === 0 && (
              <p className="emu-panel-note">Pasta vazia. Suba os jogos em <code>{libraryFolder(system, 'ROMS')}</code> no bucket <code>markys-arena-roms</code>.</p>
            )}
            <ul className="emu-panel-list">
              {(library?.roms ?? []).map(entry => (
                <li key={entry.path}>
                  <button type="button" className="emu-panel-game" disabled={loadingFile !== '' || !system.playable}
                    onClick={() => void playFromLibrary(entry)}>
                    {loadingFile === entry.path
                      ? <LoaderCircle size={15} className="emulador-spin" /> : <Play size={15} />}
                    <span>{displayNameOf(entry.name)}</span>
                    <small>{formatBytes(entry.size)}</small>
                  </button>
                  {favButton(favoriteKeyForLibrary(entry.path), displayNameOf(entry.name))}
                </li>
              ))}
            </ul>
            {library && library.saves.length > 0 && (
              <>
                <h5>SAVES da pasta</h5>
                <ul className="emu-panel-list">
                  {library.saves.map(entry => (
                    <li key={entry.path}>
                      <button type="button" className="emu-panel-game" disabled={loadingFile !== ''}
                        onClick={() => void downloadSave(entry)}>
                        {loadingFile === entry.path
                          ? <LoaderCircle size={15} className="emulador-spin" /> : <Download size={15} />}
                        <span>{entry.name}</span>
                        <small>{formatBytes(entry.size)}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </>
    );
    if (panel === 'bios') return (
      <>
        {isAdmin ? (
          <>
            <p className="emu-panel-note">
              <Cpu size={15} /> Automática da pasta <code>{libraryFolder(system, 'BIOS')}</code>:
              ao abrir um jogo, a BIOS entra junto, sem você escolher nada.
            </p>
            {autoBios
              ? <p className="emu-bios-status">Na pasta: <b>{autoBios.name}</b> ({formatBytes(autoBios.size)}){bios?.auto ? ' · em uso agora' : ''}</p>
              : <p className="emu-bios-status">Nenhuma BIOS na pasta ainda{system.bios.level === 'nenhuma' ? ' — este sistema nem pede' : ''}.</p>}
            {library && library.bios.length > 1 && (
              <p className="emu-panel-note">Também na pasta: {library.bios.filter(b => b !== autoBios).map(b => b.name).join(', ')}.</p>
            )}
          </>
        ) : (
          <>
            <p className="emu-panel-note">
              <Cpu size={15} /> {system.bios.level === 'nenhuma'
                ? 'Este sistema não pede BIOS.'
                : 'Se o jogo pedir BIOS, escolha a sua do aparelho — fica só nele, sem upload.'}
            </p>
            {bios && <p className="emu-bios-status">Em uso: <b>{bios.name}</b></p>}
            <button type="button" className="primary emu-panel-main" onClick={() => biosRef.current?.click()}>
              <FolderOpen size={17} /> {bios ? 'Trocar BIOS do aparelho' : 'Escolher BIOS do aparelho'}
            </button>
          </>
        )}
      </>
    );
    if (panel === 'favoritos') {
      const favGames = (library?.roms ?? []).filter(e => favorites.includes(favoriteKeyForLibrary(e.path)));
      const favLocal = favorites.filter(k => k.startsWith('local:'));
      return (
        <>
          <p className="emu-panel-note">Favoritos salvos neste aparelho, por sistema.</p>
          <button type="button" className={onlyFavorites ? 'emu-chip active' : 'emu-chip'}
            aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites(v => !v)}>
            <Heart size={14} /> {onlyFavorites ? 'Mostrando só favoritos' : 'Filtrar só favoritos'}
          </button>
          {favGames.length === 0 && favLocal.length === 0 && (
            <p className="emu-panel-note">Nenhum favorito ainda — toque no coração de um jogo.</p>
          )}
          <ul className="emu-panel-list">
            {favGames.map(entry => (
              <li key={entry.path}>
                <button type="button" className="emu-panel-game" disabled={loadingFile !== '' || !system.playable}
                  onClick={() => void playFromLibrary(entry)}>
                  {loadingFile === entry.path
                    ? <LoaderCircle size={15} className="emulador-spin" /> : <Play size={15} />}
                  <span>{displayNameOf(entry.name)}</span>
                </button>
                {favButton(favoriteKeyForLibrary(entry.path), displayNameOf(entry.name))}
              </li>
            ))}
            {favLocal.map(key => (
              <li key={key}>
                <span className="emu-panel-game static"><span>{key.slice(6)}</span><small>do aparelho</small></span>
                {favButton(key, key.slice(6))}
              </li>
            ))}
          </ul>
          {favLocal.length > 0 && (
            <p className="emu-panel-note">Favorito do aparelho guarda só o nome: pra jogar, coloque o arquivo de novo em ROMS.</p>
          )}
        </>
      );
    }
    if (panel === 'controles') return (
      <>
        <h5>Teclado</h5>
        <p className="emu-panel-note">Toque numa ação e aperte a tecla nova. Salvo neste aparelho; vale ao (re)abrir o jogo.</p>
        <ul className="emulador-controls-list">
          {CONTROL_ACTIONS.map(action => (
            <li key={action.slot}>
              <span>{action.label}</span>
              <button type="button" className={remapping === action.slot ? 'emulador-key listening' : 'emulador-key'}
                aria-label={`Remapear tecla de ${action.label}, atual ${controls[action.slot]}`}
                onClick={() => { setRemappingPad(null); setRemapping(action.slot); }}>
                {remapping === action.slot ? 'aperte uma tecla…' : controls[action.slot]}
              </button>
            </li>
          ))}
        </ul>
        <h5>Controle USB / Bluetooth</h5>
        {padInfo ? (
          <>
            <p className="emu-bios-status">Conectado: <b>{padInfo.id.slice(0, 48)}</b></p>
            <p className="emu-panel-note">
              Teste ao vivo — apertados agora:{' '}
              {padInfo.pressed.length ? padInfo.pressed.map(i => gamepadButtonName(i)).join(', ') : 'nenhum'}
              {padInfo.axes.some(a => Math.abs(a) > 0.35)
                ? ' · analógico: ' + padInfo.axes.map(a => a.toFixed(1)).join(' / ') : ''}
            </p>
            {padInfo.mapping !== 'standard' && (
              <p className="emu-panel-note">Este controle não usa o mapeamento padrão do navegador ({padInfo.mapping}): os botões podem não bater no core.</p>
            )}
          </>
        ) : (
          <p className="emu-panel-note">Nenhum controle detectado. Conecte por USB ou Bluetooth e aperte qualquer botão dele.</p>
        )}
        <p className="emu-panel-note">Toque numa ação e aperte o botão do controle. Salvo neste aparelho; vale ao (re)abrir o jogo.</p>
        <ul className="emulador-controls-list">
          {CONTROL_ACTIONS.map(action => (
            <li key={action.slot}>
              <span>{action.label}</span>
              <button type="button" className={remappingPad === action.slot ? 'emulador-key listening' : 'emulador-key'}
                aria-label={`Remapear botão do controle de ${action.label}, atual ${gamepadControls[action.slot]}`}
                onClick={() => { setRemapping(null); setRemappingPad(remappingPad === action.slot ? null : action.slot); }}>
                {remappingPad === action.slot ? 'aperte um botão…' : gamepadControls[action.slot]}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="emu-chip" onClick={resetControls}>
          <RotateCcw size={14} /> Restaurar padrão
        </button>
      </>
    );
    return null;
  };

  const libraryView = () => {
    if (!system.playable) {
      return (
        <div className="emu-clean-empty">
          <TriangleAlert size={36} />
          <h3>{system.name}</h3>
          <p>{system.unavailableNote}</p>
        </div>
      );
    }
    if (!isAdmin) {
      return (
        <div className="emu-clean-empty">
          <Library size={40} />
          <h3>{system.name}</h3>
          <p>Traga seu jogo: coloque a ROM do seu aparelho e jogue aqui mesmo.</p>
          <button type="button" className="primary emulador-pick" onClick={() => fileRef.current?.click()}>
            <FolderOpen size={18} /> Colocar jogo ({extensionsLabel(system)})
          </button>
          {favorites.length > 0 && (
            <p className="emu-panel-note">{favorites.length} favorito(s) neste aparelho — veja no botão FAVORITOS.</p>
          )}
        </div>
      );
    }
    if (libraryError) return <div className="emu-clean-empty"><p className="emulador-error" role="alert">{libraryError}</p></div>;
    if (!library) return <div className="emu-clean-empty"><LoaderCircle size={32} className="emulador-spin" /><p>Carregando sua biblioteca…</p></div>;
    if (library.roms.length === 0) {
      return (
        <div className="emu-clean-empty">
          <Library size={40} />
          <h3>Sua biblioteca está vazia</h3>
          <p>Suba os jogos em <code>{libraryFolder(system, 'ROMS')}</code> no bucket <code>markys-arena-roms</code> — ou coloque um do aparelho em ROMS.</p>
        </div>
      );
    }
    if (games.length === 0) {
      return (
        <div className="emu-clean-empty">
          <Search size={36} />
          <h3>Nenhum jogo encontrado</h3>
          <p>{onlyFavorites ? 'Nenhum favorito bate com a busca.' : 'Tente outro nome na pesquisa.'}</p>
        </div>
      );
    }
    if (view === 'grade') {
      return (
        <ul className="emu-grid">
          {games.map((entry, i) => (
            <li key={entry.path} className={i === selected ? 'emu-grid-card selected' : 'emu-grid-card'}>
              <button type="button" className="emu-grid-cover" aria-label={'Selecionar ' + displayNameOf(entry.name)}
                onClick={() => setSelected(i)} onDoubleClick={() => void playFromLibrary(entry)}>
                {coverOf(entry)}
              </button>
              {favButton(favoriteKeyForLibrary(entry.path), displayNameOf(entry.name))}
              <span className="emu-grid-name">{displayNameOf(entry.name)}</span>
              <button type="button" className="emu-play-btn" disabled={loadingFile !== ''}
                onClick={() => void playFromLibrary(entry)}>
                {loadingFile === entry.path ? <LoaderCircle size={15} className="emulador-spin" /> : <Play size={15} />} Jogar
              </button>
            </li>
          ))}
        </ul>
      );
    }
    if (view === 'lista') {
      return (
        <ul className="emu-list">
          {games.map((entry, i) => (
            <li key={entry.path} className={i === selected ? 'selected' : ''}>
              <button type="button" className="emu-list-main" onClick={() => setSelected(i)}
                onDoubleClick={() => void playFromLibrary(entry)}>
                <span className="emu-list-cover">{coverOf(entry)}</span>
                <span className="emu-list-name">{displayNameOf(entry.name)}</span>
                <small>{formatBytes(entry.size)}{entry.legacy ? ' · legado' : ''}</small>
              </button>
              {favButton(favoriteKeyForLibrary(entry.path), displayNameOf(entry.name))}
              <button type="button" className="emu-play-btn" disabled={loadingFile !== ''}
                onClick={() => void playFromLibrary(entry)}>
                {loadingFile === entry.path ? <LoaderCircle size={15} className="emulador-spin" /> : <Play size={15} />} Jogar
              </button>
            </li>
          ))}
        </ul>
      );
    }
    // Carrossel: selecionado grande no centro, vizinhos inclinados dos lados.
    const sel = Math.min(selected, games.length - 1);
    return (
      <div className="emu-carousel-wrap">
        <div className="emu-carousel" role="listbox" aria-label={`Jogos de ${system.shortName}`}
          tabIndex={0}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft') setSelected(s => Math.max(0, s - 1));
            if (e.key === 'ArrowRight') setSelected(s => Math.min(games.length - 1, s + 1));
            if (e.key === 'Enter' && selectedGame) void playFromLibrary(selectedGame);
          }}>
          {games.map((entry, i) => {
            const offset = i - sel;
            if (Math.abs(offset) > 4) return null;
            return (
              <button key={entry.path} type="button" role="option" aria-selected={offset === 0}
                aria-label={displayNameOf(entry.name)}
                className={offset === 0 ? 'emu-carousel-card selected' : 'emu-carousel-card'}
                style={{
                  transform: `translateX(${offset * 62}%) translateZ(${-Math.abs(offset) * 130}px) rotateY(${-offset * 34}deg)`,
                  zIndex: 10 - Math.abs(offset),
                  opacity: 1 - Math.abs(offset) * 0.22,
                }}
                onClick={() => (offset === 0 ? void playFromLibrary(entry) : setSelected(i))}>
                {coverOf(entry, offset === 0)}
              </button>
            );
          })}
        </div>
        <div className="emu-carousel-nav">
          <button type="button" className="hud-btn" aria-label="Jogo anterior" disabled={sel === 0}
            onClick={() => setSelected(s => Math.max(0, s - 1))}><ChevronLeft size={18} /></button>
          <span>{sel + 1} / {games.length}</span>
          <button type="button" className="hud-btn" aria-label="Próximo jogo" disabled={sel >= games.length - 1}
            onClick={() => setSelected(s => Math.min(games.length - 1, s + 1))}><ChevronRight size={18} /></button>
        </div>
        {selectedGame && (
          <div className="emu-selected-info">
            <h3>{displayNameOf(selectedGame.name)}</h3>
            <p>{system.shortName} · {formatBytes(selectedGame.size)}{selectedGame.legacy ? ' · legado' : ''}</p>
            <div className="emu-selected-actions">
              <button type="button" className="primary emulador-pick" disabled={loadingFile !== ''}
                onClick={() => void playFromLibrary(selectedGame)}>
                {loadingFile === selectedGame.path
                  ? <LoaderCircle size={17} className="emulador-spin" /> : <Play size={17} />}
                Jogar
              </button>
              {favButton(favoriteKeyForLibrary(selectedGame.path), displayNameOf(selectedGame.name))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={'game-screen emulador-screen' + (rom ? ' playing' : '')}>
      <GameHud title={system.name} onBack={onBack}>
        {rom && (
          <>
            <button type="button" className="hud-btn" onClick={fullscreen} aria-label="Tela cheia" title="Tela cheia">
              <Maximize size={17} />
            </button>
            {favButton(rom.favKey, displayNameOf(rom.fileName))}
            <button type="button" className="hud-btn" onClick={closeRom} aria-label="Fechar jogo" title="Fechar jogo">
              <X size={17} />
            </button>
          </>
        )}
      </GameHud>

      <input ref={fileRef} type="file" hidden
        aria-label={`Colocar jogo de ${system.shortName} do seu aparelho`}
        onChange={e => { pickFile(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={biosRef} type="file" hidden
        aria-label="Escolher BIOS do seu aparelho"
        onChange={e => { pickBios(e.target.files?.[0]); e.target.value = ''; }} />

      {!rom && (
        <header className="emu-toolbar">
          <b className="emu-toolbar-title"><Library size={17} /> {system.name}</b>
          <div className="emu-view-switch" role="group" aria-label="Visão da biblioteca">
            <button type="button" className={view === 'grade' ? 'active' : ''} aria-pressed={view === 'grade'}
              onClick={() => setView('grade')}><LayoutGrid size={15} /> Grade</button>
            <button type="button" className={view === 'carrossel' ? 'active' : ''} aria-pressed={view === 'carrossel'}
              onClick={() => setView('carrossel')}><Library size={15} /> Carrossel</button>
            <button type="button" className={view === 'lista' ? 'active' : ''} aria-pressed={view === 'lista'}
              onClick={() => setView('lista')}><List size={15} /> Lista</button>
          </div>
          <label className="emu-search">
            <Search size={16} />
            <input type="search" value={query} placeholder="Pesquisar jogo pelo nome"
              aria-label="Pesquisar jogo pelo nome"
              onChange={e => setQuery(e.target.value)} />
          </label>
          <button type="button" className={onlyFavorites ? 'emu-chip active' : 'emu-chip'}
            aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites(v => !v)}>
            <Heart size={14} fill={onlyFavorites ? '#1a1405' : 'none'} /> Favoritos
          </button>
        </header>
      )}

      <div className="emu-layout">
        <nav className="emu-rail" aria-label={`Menu do emulador ${system.shortName}`}>
          {railButton('roms', <FolderOpen size={19} />, 'ROMS')}
          {railButton('bios', <Cpu size={19} />, 'BIOS')}
          {railButton('controles', <Gamepad2 size={19} />, 'CONTROLES')}
          {railButton('favoritos', <Heart size={19} />, 'FAVORITOS')}
          {rom && (
            <>
              <span className="emu-rail-sep" aria-hidden="true" />
              <button type="button" className="emu-rail-btn" onClick={fullscreen}>
                <Maximize size={19} /><span>TELA CHEIA</span>
              </button>
              <button type="button" className="emu-rail-btn" onClick={() => stateAction('arena-emulador-save')}>
                <Save size={19} /><span>SALVAR</span>
              </button>
              <button type="button" className="emu-rail-btn" onClick={() => stateAction('arena-emulador-load')}>
                <RotateCcw size={19} /><span>CARREGAR</span>
              </button>
              <button type="button" className="emu-rail-btn" onClick={closeRom}>
                <X size={19} /><span>FECHAR</span>
              </button>
            </>
          )}
        </nav>

        {panel && (
          <aside className="emu-panel" aria-label={'Painel ' + panel}>
            <div className="emu-panel-head">
              <b>{panel === 'roms' ? 'ROMS' : panel === 'bios' ? 'BIOS' : panel === 'controles' ? 'CONTROLES' : 'FAVORITOS'}</b>
              <button type="button" className="hud-btn" aria-label="Fechar painel" onClick={() => setPanel(null)}>
                <X size={16} />
              </button>
            </div>
            <div className="emu-panel-body">{panelBody()}</div>
          </aside>
        )}

        <main className="emu-main">
          {notice && <p className="emulador-notice" role="status">{notice}</p>}
          {warning && <p className="emulador-notice" role="status">{warning}</p>}
          {error && <p className="emulador-error emu-main-error" role="alert">{error}</p>}
          {!rom && libraryView()}
          {rom && (
            <div className="emulador-stage">
              <div className="emulador-169" ref={stageRef}>
                {loadError ? (
                  <div className="emu-clean-empty">
                    <TriangleAlert size={40} />
                    <h3>Não foi possível carregar o emulador</h3>
                    <p>O carregador do EmulatorJS (CDN oficial) não respondeu, ou o core não abriu este jogo. Confira conexão e formato e tente de novo.</p>
                    {loadDiag && <p className="emulador-note">Diagnóstico: {loadDiag}</p>}
                    <button type="button" className="primary emulador-pick"
                      onClick={() => { setLoadError(false); setSession(s => s + 1); }}>
                      <RotateCcw size={17} /> Tentar de novo
                    </button>
                  </div>
                ) : (
                  <iframe
                    key={session + ':' + core + ':' + rom.fileName + ':' + rom.size + ':' + (bios?.name ?? '') + ':' + (parent?.name ?? '')}
                    ref={frameRef}
                    className="emulador-frame"
                    title={`${system.name} — ${rom.name}`}
                    srcDoc={buildEmulatorHtml({
                      gameFileName: rom.fileName,
                      gameName: rom.name,
                      gameId: gameIdFor(rom.name, rom.size, system.id),
                      core,
                      systemId: system.id,
                      biosFileName: bios?.name,
                      parentFileName: parent?.name,
                      controls,
                      gamepadControls,
                    })}
                    allow="autoplay; fullscreen; gamepad"
                    allowFullScreen
                  />
                )}
              </div>
              <p className="emulador-note">
                {displayNameOf(rom.fileName)} · {coreLabel}{bios ? ` · BIOS ${bios.name}${bios.auto ? ' (automática)' : ''}` : ''}{parent ? ` · pai ${parent.name} (automática)` : ''}
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
