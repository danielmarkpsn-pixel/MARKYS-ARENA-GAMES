import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft, ChevronRight, Cpu, Download, FolderOpen, Gamepad2, Heart,
  LayoutGrid, Library, List, LoaderCircle, Maximize, Play, RotateCcw,
  Search, TriangleAlert, X,
} from 'lucide-react';
import GameHud from './GameHud';
import {
  CONTROL_ACTIONS, autoCoverFor, buildEmulatorHtml, checkBiosFile, checkRomFile, coreForFile,
  displayNameOf, extensionsLabel, favoriteKeyForLibrary, favoriteKeyForLocal, formatBytes,
  EMULATOR_COMMAND_MESSAGE, gameIdFor, gamepadButtonName, libraryFolder, matchesSearch, mergeArcadeBlobs, mobilePadFor, padButtonClass, padSkinFor, parentSetFor, pickAutoBios,
  defaultQualityFor, probableFailureReasons,
  type EmulatorQuality,
  sanitizeFavorites, systemById, toggleFavorite,
  type EmulatorSystemId, type LibraryKind,
} from './emuladorConfig';

// Emulador (Arcade MAME/FBNeo + Retrô) — tela de biblioteca limpa, na
// estrutura da referência de dan (DuckStation Library): cabeçalho com
// busca e visões (carrossel/grade/lista), jogo selecionado em destaque,
// botões laterais em menu selecionável (ROMS, BIOS, CONTROLES, FAVORITOS)
// abrindo painel à direita. Os requisitos do sistema moram só nos
// Detalhes do catálogo — nada de painel disso aqui.
// Player = integração padrão do EmulatorJS (RetroArch em WebAssembly):
// blob URL direto no EJS_gameUrl + nome exato com extensão no
// EJS_gameName, controles/menu padrão do motor. Sem camada nossa por
// cima (settings semeados/postMessage quebravam a execução).
// Admin (dan): biblioteca é a pasta exclusiva dele no R2 privado
// (<pasta>/ROMS|BIOS|SAVES|COVERS), capa de COVERS no card, BIOS da pasta
// carrega AUTOMÁTICA ao abrir o jogo. Jogador comum não vê biblioteca:
// coloca a ROM do aparelho e, se quiser, a BIOS local opcional no menu.
// Favoritos salvos neste aparelho; controles são os padrão do motor
// (remapear é no menu Control Settings do próprio emulador).
type LibraryEntry = {
  name: string; size: number; kind: LibraryKind; path: string; legacy?: boolean;
  cover?: LibraryEntry | null;
};
type Library = { roms: LibraryEntry[]; bios: LibraryEntry[]; saves: LibraryEntry[]; covers: LibraryEntry[] };
type Panel = 'roms' | 'bios' | 'controles' | 'favoritos' | null;
type View = 'carrossel' | 'grade' | 'lista';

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
  const [rom, setRom] = useState<{ name: string; fileName: string; size: number; url: string; favKey: string } | null>(null);
  const [bios, setBios] = useState<{ name: string; url: string; auto: boolean } | null>(null);
  const [parent, setParent] = useState<{ name: string; url: string } | null>(null);
  const [mergedArcade, setMergedArcade] = useState(false);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [notice, setNotice] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [refused, setRefused] = useState('');
  const [started, setStarted] = useState(false);
  const [slowLoad, setSlowLoad] = useState(false);
  const [parentMissing, setParentMissing] = useState<string | null>(null);
  const [loadDiag, setLoadDiag] = useState('');
  const [session, setSession] = useState(0);
  const [library, setLibrary] = useState<Library | null>(null);
  const [libraryError, setLibraryError] = useState('');
  const [loadingFile, setLoadingFile] = useState('');
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [libraryRetry, setLibraryRetry] = useState(0);
  const [panel, setPanel] = useState<Panel>(null);
  const [view, setView] = useState<View>('carrossel');
  const [query, setQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selected, setSelected] = useState(0);
  const [favorites, setFavorites] = useState<string[]>(() => sanitizeFavorites(loadJson(favoritesKey(system.id))));
  const [padInfo, setPadInfo] = useState<{ id: string; mapping: string; pressed: number[]; axes: number[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const biosRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const biosFileRef = useRef<File | null>(null);
  // Blob URLs entregues direto ao player padrão; revogadas ao fechar/trocar.
  const blobUrlsRef = useRef<string[]>([]);
  const makeBlobUrl = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    blobUrlsRef.current.push(url);
    return url;
  };
  const coreRef = useRef(core);
  coreRef.current = core;
  const libraryRef = useRef<Library | null>(null);
  libraryRef.current = library;

  useEffect(() => () => {
    blobUrlsRef.current.forEach(u => URL.revokeObjectURL(u));
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const data = event.data as { type?: string; message?: string; diag?: string; refused?: boolean } | null;
      if (data?.type === 'arena-emulador-erro' && data.refused) {
        // Core recusou o conteúdo (menu do RetroArch): mantém o player e
        // mostra o motivo provável em vez de menu mudo.
        setRefused(data.message ?? 'o core recusou este jogo');
      } else if (data?.type === 'arena-emulador-erro') {
        setLoadDiag([data.diag, data.message].filter(Boolean).join(' · '));
        setLoadError(true);
      }
      if (data?.type === 'arena-emulador-etapa') { setLoadError(false); setStarted(true); setSlowLoad(false); }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Sem sinal de jogo rodando em 60s (PS1/N64 grandes demoram): avisa com
  // o motivo provável, sem derrubar o player.
  useEffect(() => {
    if (!rom || started) return;
    const timer = window.setTimeout(() => setSlowLoad(true), 60000);
    return () => window.clearTimeout(timer);
  }, [rom, started, session]);

  // Controle USB/Bluetooth: teste ao vivo no painel CONTROLES (quem
  // remapeia é o menu Control Settings do próprio emulador).
  useEffect(() => {
    if (panel !== 'controles') return;
    let raf = 0;
    const tick = () => {
      const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
      const pad = pads.find(p => p && p.connected) ?? null;
      setPadInfo(pad
        ? { id: pad.id, mapping: pad.mapping || 'sem padrão',
            pressed: pad.buttons.map((b, i) => (b.pressed ? i : -1)).filter(i => i >= 0),
            axes: Array.from(pad.axes) }
        : null);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [panel]);

  // Download com progresso real e retomada: qualquer dado que chega
  // renova o prazo (download lento mas vivo nunca é morto). Se parar de
  // vez (45s sem um byte) ou a rede cair, repete 1x automaticamente
  // retomando do byte onde parou (Range), sem recomeçar do zero.
  const fetchLibraryFile = useCallback(async (entry: LibraryEntry, onProgress?: (pct: number) => void): Promise<Blob> => {
    const url = '/api/emulador/arquivo?system=' + encodeURIComponent(system.id)
      + '&path=' + encodeURIComponent(entry.path);
    let chunks: Uint8Array[] = []; let got = 0;
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctrl = new AbortController();
      let stall = window.setTimeout(() => ctrl.abort(), 45000);
      const kick = () => { window.clearTimeout(stall); stall = window.setTimeout(() => ctrl.abort(), 45000); };
      try {
        const res = await fetch(url, {
          signal: ctrl.signal,
          headers: got > 0 ? { range: 'bytes=' + got + '-' } : undefined,
        });
        kick(); // cabeçalho chegou: conexão viva, prazo renova
        if (!res.ok && res.status !== 206) throw new Error('Não foi possível baixar da sua pasta privada.');
        if (got > 0 && res.status === 200) { chunks = []; got = 0; } // servidor ignorou o Range: recomeça
        if (!res.body) {
          const blob = await res.blob();
          return got > 0 ? new Blob([...chunks, blob] as BlobPart[]) : blob;
        }
        const rangeTotal = Number((res.headers.get('content-range') || '').split('/')[1]) || 0;
        const total = rangeTotal || (got + (Number(res.headers.get('content-length')) || 0)) || entry.size || 0;
        const reader = res.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          kick(); chunks.push(value); got += value.length;
          if (total > 0) onProgress?.(Math.min(100, Math.round((got / total) * 100)));
        }
        if (total > 0 && got < total) throw new Error('download incompleto');
        onProgress?.(100);
        return new Blob(chunks as BlobPart[]);
      } catch (err) {
        lastErr = err;
        if (err instanceof Error && err.message.includes('pasta privada')) throw err;
        // 1ª falha: retoma do byte onde parou; 2ª: erro nomeado.
      } finally { window.clearTimeout(stall); }
    }
    if (lastErr instanceof Error && lastErr.name === 'AbortError') {
      throw new Error('O download parou (sem dados por 45s, mesmo retomando). Confira a conexão e tente de novo.');
    }
    throw lastErr instanceof Error ? lastErr : new Error('Não foi possível baixar da sua pasta privada.');
  }, [system.id]);

  // Pai/BIOS pesados (kof2002.zip = 82 MB) ficam no cache do aparelho:
  // abrir o clone de novo não baixa tudo outra vez. Só admin, só neste
  // aparelho; chave inclui o tamanho pra trocar quando o arquivo mudar.
  const fetchLibraryFileCached = useCallback(async (entry: LibraryEntry): Promise<Blob> => {
    const url = '/api/emulador/arquivo?system=' + encodeURIComponent(system.id)
      + '&path=' + encodeURIComponent(entry.path);
    try {
      const cache = await caches.open('arena-emulador-v1');
      const key = url + '&size=' + entry.size;
      const hit = await cache.match(key);
      if (hit) return hit.blob();
      const blob = await fetchLibraryFile(entry, pct => setNotice('Baixando ' + entry.name + '… ' + pct + '%'));
      setNotice('');
      // Guardar no cache em segundo plano: falhar aqui nunca refaz o download.
      void cache.put(key, new Response(blob)).catch(() => {});
      return blob;
    } catch (err) {
      if (err instanceof Error && err.message.includes('pasta privada')) throw err;
      return fetchLibraryFile(entry);
    }
  }, [system.id, fetchLibraryFile]);

  // Biblioteca privada: só admin busca; jogador comum nem sabe dela.
  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    fetch('/api/emulador/roms?system=' + encodeURIComponent(system.id), { signal: AbortSignal.timeout(20000) })
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Não foi possível listar a biblioteca.');
        return data as Library;
      })
      .then(data => { if (alive) setLibrary(data); })
      .catch(err => { if (alive) setLibraryError(err instanceof Error ? err.message : 'Não foi possível listar a biblioteca.'); });
    return () => { alive = false; };
  }, [isAdmin, system.id, libraryRetry]);

  // Capas: URL direta da API (cache longo no aparelho, ver worker) —
  // nada de baixar TODAS como blob (SNES: 305 capas x 1,7 MB). O <img>
  // lazy busca só o que aparece; aqui pré-carrega a central e vizinhas.
  const coverUrlOf = useCallback((entry: LibraryEntry) => entry.cover
    ? '/api/emulador/arquivo?system=' + encodeURIComponent(system.id)
      + '&path=' + encodeURIComponent(entry.cover.path) + '&size=' + entry.cover.size
    : null, [system.id]);
  useEffect(() => {
    if (!library) return;
    const roms = library.roms;
    const sel = Math.min(selected, Math.max(roms.length - 1, 0));
    for (let i = Math.max(0, sel - 2); i <= Math.min(roms.length - 1, sel + 2); i++) {
      const url = coverUrlOf(roms[i]);
      if (url) { const img = new Image(); img.src = url; }
    }
  }, [library, selected, coverUrlOf]);

  // File com nome exato (a BIOS precisa chegar ao core como "neogeo.zip",
  // "scph5501.bin"... — blob sem nome não é reconhecido).
  const asNamedFile = (name: string, blob: Blob): File =>
    blob instanceof File && blob.name === name ? blob : new File([blob], name, { type: blob.type });
  const setBiosFile = (name: string, blob: Blob, auto: boolean) => {
    biosFileRef.current = asNamedFile(name, blob);
    setBios({ name, url: makeBlobUrl(blob), auto });
  };

  // Abre o jogo. BIOS: a já escolhida (local) fica; sem ela, admin pega a
  // BIOS automática da pasta BIOS do sistema, sem pedir nada.
  const startRom = async (fileName: string, size: number, blob: Blob, favKey: string) => {
    const check = checkRomFile(fileName, size, system.id);
    if (!check.ok) { setError(check.error); return; }
    if (isAdmin && !biosFileRef.current) {
      const auto = libraryRef.current ? pickAutoBios(system, libraryRef.current.bios) : null;
      if (auto) {
        try { setBiosFile(auto.name, await fetchLibraryFileCached(auto), true); }
        catch { setNotice('Não consegui carregar a BIOS automática da pasta — o jogo abre sem ela.'); }
      }
    }
    // Clone split (ex.: kf2k2mp2) precisa da ROM pai ao lado: busca
    // automática na biblioteca; sem pai, avisa em vez de cair no menu
    // do RetroArch sem explicação.
    setParent(null);
    setParentMissing(null);
    let parentBlob: Blob | null = null;
    const parentSet = system.id === 'arcade' ? parentSetFor(fileName) : null;
    if (parentSet) {
      const entry = libraryRef.current?.roms.find(r => r.name.toLowerCase() === parentSet + '.zip');
      if (entry) {
        try {
          parentBlob = await fetchLibraryFileCached(entry);
          setParent({ name: entry.name, url: makeBlobUrl(parentBlob) });
        } catch { setNotice('Não consegui carregar a ROM pai ' + parentSet + '.zip — este clone não abre sem ela.'); }
      } else {
        setParentMissing(parentSet);
        setNotice('Este jogo é clone e precisa da ROM pai ' + parentSet + '.zip na pasta MAME/ROMS pra abrir.');
      }
    }
    // Arcade: BIOS/pai fundidos DENTRO do zip do jogo. O externalFiles
    // do EmulatorJS não escreve no FS do motor (provado 2026-12-19 com
    // o set real: FBNeo "romset missing", MAME no menu) — dentro do
    // zip o core acha tudo e abre.
    let gameBlob = blob;
    const biosBlob = biosFileRef.current;
    if (system.id === 'arcade' && /\.zip$/i.test(fileName) && (biosBlob || parentBlob)) {
      const totalSize = blob.size + (parentBlob?.size ?? 0) + (biosBlob?.size ?? 0);
      if (totalSize > 30 * 1024 * 1024) {
        setNotice('Jogo pesado (' + formatBytes(totalSize) + ' com pai/BIOS): preparando sem travar a tela — no celular pode demorar pra abrir.');
      }
      try {
        gameBlob = await mergeArcadeBlobs([
          { blob, kind: 'game' },
          ...(parentBlob ? [{ blob: parentBlob, kind: 'parent' as const }] : []),
          ...(biosBlob ? [{ blob: biosBlob, kind: 'bios' as const }] : []),
        ], (done, total) => {
          if (totalSize > 30 * 1024 * 1024) {
            setNotice('Preparando o jogo… ' + Math.round((done / total) * 100) + '% (' + formatBytes(totalSize) + ')');
          }
        });
        setMergedArcade(true);
        setNotice('');
      } catch { setMergedArcade(false); }
    } else {
      setMergedArcade(false);
    }
    const url = makeBlobUrl(gameBlob);
    setError('');
    setWarning(check.warning ?? '');
    setLoadError(false);
    setRefused('');
    setStarted(false);
    setSlowLoad(false);
    // Extensão inequívoca dita o core (.sms/.gg → segaMS); .zip preserva a
    // escolha FBNeo ⇄ MAME 2003 feita no painel.
    setCore(coreForFile(system, fileName, coreRef.current));
    setPaused(false);
    setRom({ name: check.gameName, fileName, size, url, favKey });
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
      const blob = await fetchLibraryFile(entry, pct => setDownloadPct(pct));
      setDownloadPct(null);
      await startRom(entry.name, blob.size, blob, favoriteKeyForLibrary(entry.path));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível baixar da sua pasta privada.');
    } finally { setLoadingFile(''); setDownloadPct(null); }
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
    setRom(null);
    setWarning('');
    setLoadError(false);
    setRefused('');
    setStarted(false);
    setSlowLoad(false);
    if (fileRef.current) fileRef.current.value = '';
  };
  const [paused, setPaused] = useState(false);
  // Qualidade: N64/PS1 nascem Leve; escolha fica neste aparelho por sistema.
  // Trocar recarrega o jogo (opção de core só vale na abertura).
  const [quality, setQuality] = useState<EmulatorQuality>(() => {
    const saved = loadJson('arena-emulador-qualidade-' + system.id);
    return saved === 'leve' || saved === 'normal' ? saved : defaultQualityFor(system.id);
  });
  const changeQuality = (q: EmulatorQuality) => {
    if (q === quality) return;
    setQuality(q);
    saveJson('arena-emulador-qualidade-' + system.id, q);
    setPaused(false); setStarted(false); setSession(v => v + 1);
  };
  const qualityMenu = (
    <span className="emu-quality" role="group" aria-label="Qualidade">
      <span>Qualidade</span>
      <button type="button" className={quality === 'leve' ? 'active' : ''} aria-pressed={quality === 'leve'}
        onClick={() => changeQuality('leve')}>Leve</button>
      <button type="button" className={quality === 'normal' ? 'active' : ''} aria-pressed={quality === 'normal'}
        onClick={() => changeQuality('normal')}>Normal</button>
    </span>
  );
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [pressedSlots, setPressedSlots] = useState<Set<number>>(new Set());
  const stickDirsRef = useRef<Set<number>>(new Set());
  const stickPointerRef = useRef<number | null>(null);
  // Quem segura cada slot (multi-touch): slot só solta quando o último
  // dedo sai — botão nunca fica pressionado/trancado (dan, 2026-12-21).
  const holdersRef = useRef<Map<number, Set<number>>>(new Map());
  const sendCommand = (acao: string, slot?: number, valor?: boolean | number) => {
    frameRef.current?.contentWindow?.postMessage(
      { type: EMULATOR_COMMAND_MESSAGE, acao, slot, valor }, '*');
  };
  // Valor assinado pros eixos analógicos (C do N64): cima/esquerda negativos.
  const slotValue = (slot: number, down: boolean) =>
    !down ? 0 : slot === 16 || slot === 17 ? 32767 : true;
  const padPress = (slot: number, down: boolean, pointerId = -1, signed?: number) => {
    const holders = holdersRef.current.get(slot) ?? new Set<number>();
    if (down) {
      if (holders.has(pointerId)) return;
      holders.add(pointerId); holdersRef.current.set(slot, holders);
      if (holders.size === 1) {
        sendCommand('input', slot, signed ?? slotValue(slot, true));
        setPressedSlots(prev => new Set(prev).add(slot));
      }
    } else {
      holders.delete(pointerId);
      if (holders.size === 0) {
        holdersRef.current.delete(slot);
        sendCommand('input', slot, 0);
        setPressedSlots(prev => { const n = new Set(prev); n.delete(slot); return n; });
      } else holdersRef.current.set(slot, holders);
    }
  };
  const releaseAllPad = useCallback(() => {
    holdersRef.current.forEach((_h, slot) => sendCommand('input', slot, 0));
    holdersRef.current.clear(); stickDirsRef.current.clear();
    stickPointerRef.current = null; setPressedSlots(new Set()); setKnob({ x: 0, y: 0 });
  }, []);
  useEffect(() => {
    const onVis = () => { if (document.hidden) releaseAllPad(); };
    window.addEventListener('blur', releaseAllPad);
    document.addEventListener('visibilitychange', onVis);
    return () => { window.removeEventListener('blur', releaseAllPad);
      document.removeEventListener('visibilitychange', onVis); };
  }, [releaseAllPad]);
  const stickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    let dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    let dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    setKnob({ x: dx, y: dy });
    const want = new Set<number>();
    if (dy < -0.35) want.add(4); if (dy > 0.35) want.add(5);
    if (dx < -0.35) want.add(6); if (dx > 0.35) want.add(7);
    const pid = stickPointerRef.current ?? -2;
    stickDirsRef.current.forEach(slot => { if (!want.has(slot)) padPress(slot, false, pid); });
    want.forEach(slot => { if (!stickDirsRef.current.has(slot)) padPress(slot, true, pid); });
    stickDirsRef.current = want;
  };
  const stickEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerRef.current !== e.pointerId) return;
    stickDirsRef.current.forEach(slot => padPress(slot, false, e.pointerId));
    stickDirsRef.current = new Set(); stickPointerRef.current = null; setKnob({ x: 0, y: 0 });
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* já solto */ }
  };
  const fullscreen = () => {
    (stageRef.current ?? frameRef.current)?.requestFullscreen?.().catch(() => {});
  };
  const toggleFav = (key: string) => {
    const next = toggleFavorite(favorites, key);
    setFavorites(next);
    saveJson(favoritesKey(system.id), next);
  };
  const games = useMemo(() => (library?.roms ?? []).filter(entry =>
    matchesSearch(displayNameOf(entry.name) + ' ' + entry.name, query)
    && (!onlyFavorites || favorites.includes(favoriteKeyForLibrary(entry.path)))),
  [library, query, onlyFavorites, favorites]);
  useEffect(() => { setSelected(0); }, [query, onlyFavorites, view]);
  const selectedGame = games[Math.min(selected, Math.max(games.length - 1, 0))] ?? null;
  const autoBios = library ? pickAutoBios(system, library.bios) : null;
  const coreLabel = system.cores.find(c => c.id === core)?.label ?? core;

  // Capa real de COVERS vence; sem ela, capa automática procedural:
  // cor/padrão próprios do jogo sobre preto/dourado da casa.
  const coverOf = (entry: LibraryEntry, big = false) => {
    const coverUrl = coverUrlOf(entry);
    if (coverUrl) {
      return <img src={coverUrl} alt={`Capa de ${displayNameOf(entry.name)}`} draggable={false}
        loading={big ? 'eager' : 'lazy'} decoding="async"
        fetchPriority={big ? 'high' : 'low'} />;
    }
    const cover = autoCoverFor(system, entry.name);
    return (
      <span className={'emu-auto-cover pattern-' + cover.pattern + (big ? ' big' : '')} aria-hidden="true"
        style={{
          '--cover-hue': cover.hue, '--cover-hue2': cover.hue2, '--cover-angle': cover.angle + 'deg',
        } as React.CSSProperties}>
        <span className="emu-auto-cover-system">{cover.systemLabel}</span>
        <span className="emu-auto-cover-emblem">{cover.initials}</span>
        <span className="emu-auto-cover-title">{cover.title}</span>
        <span className="emu-auto-cover-foot">MARKYS ARENA</span>
      </span>
    );
  };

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
        <p className="emu-panel-note">
          Controles padrão do emulador. Pra remapear teclado ou controle,
          use o menu <b>Control Settings</b> na barra do próprio jogo.
        </p>
        <h5>Teclado (padrão)</h5>
        <ul className="emulador-controls-list">
          {CONTROL_ACTIONS.map(action => (
            <li key={action.slot}>
              <span>{action.label}</span>
              <span className="emulador-key">{action.defaultKey}</span>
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
        <p className="emu-panel-note">No celular, os botões de toque do emulador aparecem na tela do jogo.</p>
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
    if (libraryError) return <div className="emu-clean-empty"><p className="emulador-error" role="alert">{libraryError}</p><button type="button" className="primary" onClick={() => { setLibraryError(''); setLibraryRetry(v => v + 1); }}>Tentar de novo</button></div>;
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
                {loadingFile === entry.path ? <LoaderCircle size={15} className="emulador-spin" /> : <Play size={15} />} {loadingFile === entry.path && downloadPct !== null ? 'Baixando ' + downloadPct + '%' : 'Jogar'}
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
                {loadingFile === entry.path ? <LoaderCircle size={15} className="emulador-spin" /> : <Play size={15} />} {loadingFile === entry.path && downloadPct !== null ? 'Baixando ' + downloadPct + '%' : 'Jogar'}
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
          onScroll={e => {
            // Celular: deslizar pelo touch (scroll-snap); a capa central vira a selecionada.
            if (window.innerWidth > 720) return;
            const el = e.currentTarget;
            const card = el.children[0] as HTMLElement | undefined;
            if (!card) return;
            const step = card.offsetWidth + 14;
            const idx = Math.max(0, Math.min(games.length - 1, Math.round(el.scrollLeft / step)));
            if (idx !== sel) setSelected(idx);
          }}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft') setSelected(s => Math.max(0, s - 1));
            if (e.key === 'ArrowRight') setSelected(s => Math.min(games.length - 1, s + 1));
            if (e.key === 'Enter' && selectedGame) void playFromLibrary(selectedGame);
          }}>
          {games.map((entry, i) => {
            const offset = i - sel;
            return (
              <button key={entry.path} type="button" role="option" aria-selected={offset === 0}
                aria-label={displayNameOf(entry.name)}
                className={(offset === 0 ? 'emu-carousel-card selected' : 'emu-carousel-card') + (Math.abs(offset) > 4 ? ' far' : '')}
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
              <div className="emu-mobile-head">
                <span className="emu-mobile-system">MARKYS ARENA · {system.shortName.toUpperCase()}</span>
                <b className="emu-mobile-title">{displayNameOf(rom.fileName)}</b>
                <div className="emu-mobile-actions">
                  <button type="button" onClick={() => { sendCommand('pausar'); setPaused(v => !v); }}>
                    {paused ? 'Continuar' : 'Pausar'}</button>
                  <button type="button" onClick={() => sendCommand('reiniciar')}>Reiniciar</button>
                  <button type="button" onClick={() => sendCommand('salvar')}>Salvar estado</button>
                  <button type="button" onClick={() => sendCommand('carregar')}>Carregar estado</button>
                  <button type="button" onClick={fullscreen}>Tela cheia</button>
                </div>
                <div className="emu-mobile-quality">{qualityMenu}</div>
              </div>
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
                    key={session + ':' + quality + ':' + core + ':' + rom.fileName + ':' + rom.size + ':' + (bios?.name ?? '') + ':' + (parent?.name ?? '')}
                    ref={frameRef}
                    className="emulador-frame"
                    title={`${system.name} — ${rom.name}`}
                    srcDoc={buildEmulatorHtml({
                      gameFileName: rom.fileName,
                      gameUrl: rom.url,
                      gameId: gameIdFor(rom.name, rom.size, system.id),
                      core,
                      quality,
                      systemId: system.id,
                      bios: bios && !mergedArcade ? { name: bios.name, url: bios.url } : undefined,
                      parent: parent && !mergedArcade ? { name: parent.name, url: parent.url } : undefined,
                    })}
                    allow="autoplay; fullscreen; gamepad"
                    allowFullScreen
                  />
                )}
              </div>
              {(() => { const pad = mobilePadFor(system.id, core); const btn = (b: { label: string; slot: number; pos: string; signed?: number }, cls: string) => (
                <button key={b.label + b.slot + (b.signed ?? '')} type="button" aria-label={'Botão ' + b.label}
                  className={cls + ' pos-' + b.pos + ' ' + padButtonClass(b.label) + (pressedSlots.has(b.slot) ? ' pressed' : '')}
                  onPointerDown={e => { e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sem captura */ } padPress(b.slot, true, e.pointerId, b.signed); }}
                  onPointerUp={e => { padPress(b.slot, false, e.pointerId); try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* já solto */ } }}
                  onPointerCancel={e => padPress(b.slot, false, e.pointerId)}
                  onLostPointerCapture={e => padPress(b.slot, false, e.pointerId)}
                  onContextMenu={e => e.preventDefault()}>{b.label}</button>); return (
              <div className={'emu-mobile-pad skin-' + padSkinFor(system.id, core)} aria-label={'Controle de ' + system.shortName}>
                {pad.shoulders.length > 0 && (
                  <div className="emu-pad-shoulders">{pad.shoulders.map(b => btn(b, 'emu-pad-shoulder'))}</div>)}
                <div className="emu-pad-main">
                  <div className="emu-pad-stick" role="application" aria-label="Direcional"
                    onPointerDown={e => { e.preventDefault(); if (stickPointerRef.current !== null) return; stickPointerRef.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sem captura */ } stickMove(e); }}
                    onPointerMove={e => { if (stickPointerRef.current === e.pointerId) stickMove(e); }}
                    onPointerUp={stickEnd} onPointerCancel={stickEnd} onLostPointerCapture={stickEnd}
                    onContextMenu={e => e.preventDefault()}>
                    <span className="emu-pad-knob" style={{ transform: `translate(${knob.x * 26}px, ${knob.y * 26}px)` }} />
                  </div>
                  <div className="emu-pad-center">
                    {pad.selectLabel && btn({ label: pad.selectLabel, slot: 2, pos: 'select' }, 'emu-pad-pill')}
                    {btn({ label: pad.startLabel, slot: system.id === 'mastersystem' ? 3 : 3, pos: 'start' }, 'emu-pad-pill')}
                  </div>
                  <div className="emu-pad-buttons">{pad.buttons.map(b => btn(b, 'emu-pad-btn'))}</div>
                </div>
              </div>); })()}
              {(refused || slowLoad) && (
                <div className="emu-refused" role="alert">
                  <b>{refused ? 'O core recusou este jogo' : 'O jogo ainda não deu sinal de vida'}</b>
                  <span>{refused || 'Pode ser download grande (PS1/N64), conexão lenta — ou o core recusou o conteúdo e caiu no menu do RetroArch.'}</span>
                  <ul>
                    {probableFailureReasons({
                      system, fileName: rom.fileName, core,
                      biosName: bios?.name ?? null, parentMissing,
                    }).map(reason => <li key={reason}>{reason}</li>)}
                  </ul>
                  <span>Se nada disso for o caso, me diga o nome exato do arquivo e o sistema que eu confiro esse jogo.</span>
                </div>
              )}
              <p className="emulador-note">
                {displayNameOf(rom.fileName)} · {coreLabel}{bios ? ` · BIOS ${bios.name}${bios.auto ? ' (automática)' : ''}` : ''}{parent ? ` · pai ${parent.name} (automática)` : ''} {qualityMenu}
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
