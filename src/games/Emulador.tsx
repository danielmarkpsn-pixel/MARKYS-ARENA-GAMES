import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download, FolderOpen, Gamepad2, Library, LoaderCircle, Maximize, Menu,
  Play, RotateCcw, Save, ShieldCheck, TriangleAlert, Upload, X,
} from 'lucide-react';
import GameHud from './GameHud';
import {
  CONTROL_ACTIONS, buildEmulatorHtml, checkBiosFile, checkRomFile, coreForFile,
  defaultControlMapping, emulatorKeyName, extensionsLabel, formatBytes, gameIdFor,
  libraryFolder, sanitizeControlMapping, systemById,
  type ControlMapping, type EmulatorSystemId, type LibraryKind,
} from './emuladorConfig';

// Emulador (Arcade MAME/FBNeo + Retrô): ROM local do jogador, blob no
// aparelho, EmulatorJS via CDN oficial em iframe. Sem limitador de
// formato/tamanho (aviso honesto de memória/formato recomendado).
// Admin (dan) vê a pasta exclusiva pessoal dele no R2 privado:
// <sistema>/ROMS|BIOS|SAVES|COVERS (+ legado raiz/<sistema>/), com capa da
// pasta COVERS no card da ROM. Jogador comum não vê biblioteca nenhuma.
// Tela estilo 16:9 com menu lateral de opções do emulador (core, BIOS,
// controles remapeáveis salvos no aparelho, tela cheia, salvar/carregar
// estado, exigências, trocar ROM, fechar). Jogo 4:3 não distorce: o
// EmulatorJS mantém a proporção e as laterais ficam na moldura da casa.
type LibraryEntry = {
  name: string; size: number; kind: LibraryKind; path: string; legacy?: boolean;
  cover?: LibraryEntry | null;
};
type Library = { roms: LibraryEntry[]; bios: LibraryEntry[]; saves: LibraryEntry[]; covers: LibraryEntry[] };

const controlsKey = (systemId: string) => 'arena-emulador-controles-' + systemId;
function loadControls(systemId: string): ControlMapping {
  try {
    const raw = window.localStorage.getItem(controlsKey(systemId));
    return sanitizeControlMapping(raw ? JSON.parse(raw) : null);
  } catch { return defaultControlMapping(); }
}

export default function Emulador({ onBack, isAdmin = false, systemId = 'arcade' }: {
  onBack: () => void; isAdmin?: boolean; systemId?: EmulatorSystemId;
}) {
  const system = systemById(systemId);
  const [core, setCore] = useState(system.cores[0].id);
  const [rom, setRom] = useState<{ name: string; fileName: string; size: number; url: string } | null>(null);
  const [bios, setBios] = useState<{ name: string; url: string } | null>(null);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [notice, setNotice] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [session, setSession] = useState(0);
  const [library, setLibrary] = useState<Library | null>(null);
  const [libraryError, setLibraryError] = useState('');
  const [loadingFile, setLoadingFile] = useState('');
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [menuOpen, setMenuOpen] = useState(true);
  const [controls, setControls] = useState<ControlMapping>(() => loadControls(system.id));
  const [remapping, setRemapping] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const biosRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const romUrlRef = useRef<string | null>(null);
  const biosUrlRef = useRef<string | null>(null);
  const coverUrlsRef = useRef<string[]>([]);

  const revokeRom = useCallback(() => {
    if (romUrlRef.current) URL.revokeObjectURL(romUrlRef.current);
    romUrlRef.current = null;
  }, []);
  const revokeBios = useCallback(() => {
    if (biosUrlRef.current) URL.revokeObjectURL(biosUrlRef.current);
    biosUrlRef.current = null;
  }, []);
  useEffect(() => () => {
    revokeRom(); revokeBios();
    coverUrlsRef.current.forEach(u => URL.revokeObjectURL(u));
  }, [revokeRom, revokeBios]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const data = event.data as { type?: string; action?: string } | null;
      if (data?.type === 'arena-emulador-erro') setLoadError(true);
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

  // Remapeamento: próxima tecla vira a tecla da ação, salva no aparelho.
  useEffect(() => {
    if (remapping === null) return;
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      if (event.key !== 'Escape') {
        const next = { ...controls, [remapping]: emulatorKeyName(event.key) };
        setControls(next);
        try { window.localStorage.setItem(controlsKey(system.id), JSON.stringify(next)); } catch { /* sessão */ }
        setNotice('Controle salvo neste aparelho. Vale ao (re)abrir a ROM.');
      }
      setRemapping(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [remapping, controls, system.id]);

  const startRom = (fileName: string, size: number, blob: Blob) => {
    const check = checkRomFile(fileName, size, system.id);
    if (!check.ok) { setError(check.error); return false; }
    revokeRom();
    const url = URL.createObjectURL(blob);
    romUrlRef.current = url;
    setError('');
    setWarning(check.warning ?? '');
    setLoadError(false);
    setCore(coreForFile(system, fileName));
    setRom({ name: check.gameName, fileName, size, url });
    setSession(s => s + 1);
    return true;
  };
  const pickFile = (file: File | undefined) => { if (file) startRom(file.name, file.size, file); };

  const applyBios = (name: string, blob: Blob) => {
    const check = checkBiosFile(name, blob.size);
    if (!check.ok) { setError(check.error); return; }
    revokeBios();
    const url = URL.createObjectURL(blob);
    biosUrlRef.current = url;
    setError('');
    setBios({ name, url });
    setSession(s => s + 1);
  };
  const pickBios = (file: File | undefined) => { if (file) applyBios(file.name, file); };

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

  const fetchLibraryFile = async (entry: LibraryEntry): Promise<Blob> => {
    const res = await fetch('/api/emulador/arquivo?system=' + encodeURIComponent(system.id)
      + '&path=' + encodeURIComponent(entry.path));
    if (!res.ok) throw new Error('Não foi possível baixar da sua pasta privada.');
    return res.blob();
  };

  // Capas da pasta COVERS viram blob local pro card da ROM.
  useEffect(() => {
    if (!library) return;
    let alive = true;
    const withCover = library.roms.filter(r => r.cover);
    void Promise.all(withCover.map(async romEntry => {
      try {
        const blob = await fetchLibraryFile(romEntry.cover as LibraryEntry);
        const url = URL.createObjectURL(blob);
        coverUrlsRef.current.push(url);
        if (alive) setCoverUrls(prev => ({ ...prev, [romEntry.path]: url }));
      } catch { /* capa é enfeite: sem ela o card segue sem imagem */ }
    }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library]);

  const withLoading = async (entry: LibraryEntry, fn: (blob: Blob) => void) => {
    setLoadingFile(entry.path);
    setError('');
    try { fn(await fetchLibraryFile(entry)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível baixar da sua pasta privada.'); }
    finally { setLoadingFile(''); }
  };
  const playFromLibrary = (entry: LibraryEntry) =>
    void withLoading(entry, blob => { startRom(entry.name, blob.size, blob); });
  const biosFromLibrary = (entry: LibraryEntry) =>
    void withLoading(entry, blob => applyBios(entry.name, blob));
  const downloadSave = (entry: LibraryEntry) =>
    void withLoading(entry, blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = entry.name; a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    });

  const closeRom = () => {
    revokeRom();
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
  const resetControls = () => {
    const next = defaultControlMapping();
    setControls(next);
    try { window.localStorage.removeItem(controlsKey(system.id)); } catch { /* sessão */ }
    setNotice('Controles restaurados pro padrão. Vale ao (re)abrir a ROM.');
  };

  const coreLabel = system.cores.find(c => c.id === core)?.label ?? core;
  const libraryEmpty = library && library.roms.length + library.bios.length + library.saves.length + library.covers.length === 0;

  const requirements = (
    <section className="emulador-requirements" aria-label={`Exigências do ${system.shortName}`}>
      <h4>Exigências do {system.shortName}</h4>
      <dl>
        <div><dt>BIOS</dt><dd><b>{system.bios.label}.</b> {system.bios.note}</dd></div>
        <div><dt>Formatos recomendados</dt><dd>{extensionsLabel(system)} — sem limitador de formato/tamanho; fora do recomendado pode não abrir, e arquivo gigante ocupa memória e pode travar o aparelho.</dd></div>
        <div><dt>Peso / performance</dt><dd>{system.performance}</dd></div>
        <div><dt>Aparelho recomendado</dt><dd>{system.device}</dd></div>
        <div><dt>Controles</dt><dd>{system.controls}</dd></div>
      </dl>
    </section>
  );

  const sideMenu = (
    <aside className={menuOpen ? 'emulador-menu open' : 'emulador-menu'} aria-label={`Opções do emulador ${system.shortName}`}>
      <div className="emulador-menu-head">
        <b>{system.shortName}</b>
        <button type="button" className="hud-btn" aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
          aria-expanded={menuOpen} onClick={() => setMenuOpen(o => !o)}>
          {menuOpen ? <X size={16} /> : <Menu size={16} />}
        </button>
      </div>
      {menuOpen && (
        <div className="emulador-menu-body">
          {system.cores.length > 1 && (
            <section>
              <h5>Core</h5>
              {system.cores.map(c => (
                <button key={c.id} type="button" title={c.hint}
                  className={core === c.id ? 'emulador-menu-btn active' : 'emulador-menu-btn'}
                  aria-pressed={core === c.id}
                  onClick={() => { setCore(c.id); setLoadError(false); setSession(s => s + 1); }}>
                  {c.label}
                </button>
              ))}
            </section>
          )}
          <section>
            <h5>ROM e BIOS</h5>
            <button type="button" className="emulador-menu-btn" disabled={!system.playable}
              onClick={() => fileRef.current?.click()}>
              <FolderOpen size={15} /> {rom ? 'Trocar ROM' : 'Escolher ROM'}
            </button>
            <button type="button" className="emulador-menu-btn" onClick={() => biosRef.current?.click()}>
              <Upload size={15} /> {bios ? `BIOS: ${bios.name}` : 'Selecionar BIOS'}
            </button>
            {bios && (
              <button type="button" className="emulador-menu-btn"
                onClick={() => { revokeBios(); setBios(null); setSession(s => s + 1); }}>
                <X size={15} /> Remover BIOS
              </button>
            )}
          </section>
          {rom && (
            <section>
              <h5>Partida</h5>
              <button type="button" className="emulador-menu-btn" onClick={fullscreen}>
                <Maximize size={15} /> Tela cheia
              </button>
              <button type="button" className="emulador-menu-btn" onClick={() => stateAction('arena-emulador-save')}>
                <Save size={15} /> Salvar estado
              </button>
              <button type="button" className="emulador-menu-btn" onClick={() => stateAction('arena-emulador-load')}>
                <RotateCcw size={15} /> Carregar estado
              </button>
              <button type="button" className="emulador-menu-btn" onClick={closeRom}>
                <X size={15} /> Fechar ROM
              </button>
            </section>
          )}
          <section>
            <h5><Gamepad2 size={14} /> Controles (teclado)</h5>
            <p className="emulador-menu-note">Toque numa ação e aperte a tecla nova. Salvo neste aparelho, por sistema; vale ao (re)abrir a ROM. Controle USB/Bluetooth e toque na tela são do próprio emulador (botão de controle na barra dele).</p>
            <ul className="emulador-controls-list">
              {CONTROL_ACTIONS.map(action => (
                <li key={action.slot}>
                  <span>{action.label}</span>
                  <button type="button" className={remapping === action.slot ? 'emulador-key listening' : 'emulador-key'}
                    aria-label={`Remapear ${action.label}, tecla atual ${controls[action.slot]}`}
                    onClick={() => setRemapping(action.slot)}>
                    {remapping === action.slot ? 'aperte uma tecla…' : controls[action.slot]}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="emulador-menu-btn" onClick={resetControls}>
              <RotateCcw size={15} /> Restaurar padrão
            </button>
          </section>
          <section>
            <h5>Exigências</h5>
            <p className="emulador-menu-note"><b>{system.bios.label}.</b> {system.performance} {system.device}</p>
          </section>
        </div>
      )}
    </aside>
  );

  return (
    <div className="game-screen emulador-screen">
      <GameHud title={system.name} onBack={onBack}>
        {rom && (
          <>
            <button type="button" className="hud-btn" onClick={fullscreen} aria-label="Tela cheia" title="Tela cheia">
              <Maximize size={17} />
            </button>
            <button type="button" className="hud-btn" onClick={closeRom} aria-label="Fechar ROM" title="Fechar ROM">
              <X size={17} />
            </button>
          </>
        )}
      </GameHud>

      <input ref={fileRef} type="file" hidden
        aria-label={`Escolher ROM de ${system.shortName} do seu aparelho`}
        onChange={e => pickFile(e.target.files?.[0])} />
      <input ref={biosRef} type="file" hidden
        aria-label="Escolher BIOS do seu aparelho"
        onChange={e => pickBios(e.target.files?.[0])} />

      <div className="emulador-layout">
        {sideMenu}
        <div className="emulador-main">
          {notice && <p className="emulador-notice" role="status">{notice}</p>}
          {warning && <p className="emulador-notice" role="status">{warning}</p>}
          {!rom && (
            <div className="emulador-empty">
              <h3>{system.name}</h3>
              <p>{system.subtitle}. Traga sua ROM: escolha o arquivo do seu aparelho e jogue aqui mesmo, sem limitador de formato/tamanho.</p>
              <p className="emulador-privacy">
                <ShieldCheck size={16} /> A ROM roda 100% no seu navegador.
                {isAdmin
                  ? ' A pasta abaixo é exclusiva sua — jogador nenhum vê ou baixa dela.'
                  : ' Nada é enviado nem hospedado pela Arena pra você — traga a sua ROM.'}
              </p>
              {requirements}
              {!system.playable && (
                <p className="emulador-error" role="alert">
                  <TriangleAlert size={16} /> {system.unavailableNote}
                </p>
              )}
              {system.playable && (
                <div className="emulador-actions">
                  <button type="button" className="primary emulador-pick" onClick={() => fileRef.current?.click()}>
                    <FolderOpen size={18} /> Escolher ROM (recomendado: {extensionsLabel(system)})
                  </button>
                  <button type="button" className="secondary emulador-pick" onClick={() => biosRef.current?.click()}>
                    <FolderOpen size={18} /> {bios ? `BIOS: ${bios.name}` : 'BIOS (opcional)'}
                  </button>
                </div>
              )}
              {error && <p className="emulador-error" role="alert">{error}</p>}

              {isAdmin && (
                <section className="emulador-library" aria-label="Minha pasta exclusiva pessoal">
                  <h4><Library size={17} /> Minha pasta exclusiva — {system.shortName}</h4>
                  <p>Só você vê: <code>{libraryFolder(system, 'ROMS')}</code> <code>{libraryFolder(system, 'BIOS')}</code>{' '}
                    <code>{libraryFolder(system, 'SAVES')}</code> <code>{libraryFolder(system, 'COVERS')}</code> no bucket{' '}
                    <code>markys-arena-roms</code>, sem limitador — suba as pastas inteiras pelo Cloudflare.
                    Arquivo antigo {system.id === 'arcade' ? 'na raiz ou em arcade/' : 'nos nomes antigos de pasta'} continua aparecendo.
                    Capa em COVERS com o mesmo nome da ROM aparece no card dela.</p>
                  {libraryError && <p className="emulador-error" role="alert">{libraryError}</p>}
                  {!library && !libraryError && <p>Carregando sua pasta…</p>}
                  {libraryEmpty && (
                    <p>Pasta vazia ainda. Suba pelo painel da Cloudflare → R2 → <code>markys-arena-roms</code> →{' '}
                      <code>{system.folder}/ROMS</code> (e BIOS/SAVES/COVERS) — passo a passo em <code>docs/emulador.md</code>.</p>
                  )}
                  {library && library.roms.length > 0 && (
                    <>
                      <h5>ROMS ({library.roms.length})</h5>
                      <ul className="emulador-rom-grid">
                        {library.roms.map(entry => (
                          <li key={entry.path} className="emulador-rom-card">
                            {coverUrls[entry.path]
                              ? <img src={coverUrls[entry.path]} alt={`Capa de ${entry.name}`} />
                              : <span className="emulador-rom-nocover" aria-hidden="true">{system.shortName}</span>}
                            <span className="emulador-library-name" title={entry.name}>{entry.name}</span>
                            <span className="emulador-library-size">{formatBytes(entry.size)}{entry.legacy ? ' · legado' : ''}</span>
                            <button type="button" className="hud-btn"
                              disabled={loadingFile !== '' || !system.playable}
                              title={system.playable ? 'Jogar ' + entry.name : 'Sem core disponível ainda'}
                              onClick={() => playFromLibrary(entry)}>
                              {loadingFile === entry.path
                                ? <LoaderCircle size={16} className="emulador-spin" />
                                : <Play size={16} />}
                              Jogar
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {library && library.bios.length > 0 && (
                    <>
                      <h5>BIOS ({library.bios.length})</h5>
                      <ul className="emulador-library-list">
                        {library.bios.map(entry => (
                          <li key={entry.path}>
                            <span className="emulador-library-name">{entry.name}<small>BIOS</small></span>
                            <span className="emulador-library-size">{formatBytes(entry.size)}</span>
                            <button type="button" className="hud-btn" disabled={loadingFile !== ''}
                              title={'Usar ' + entry.name + ' como BIOS'}
                              onClick={() => biosFromLibrary(entry)}>
                              {loadingFile === entry.path
                                ? <LoaderCircle size={16} className="emulador-spin" />
                                : <Play size={16} />}
                              Usar BIOS
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {library && library.saves.length > 0 && (
                    <>
                      <h5>SAVES ({library.saves.length})</h5>
                      <ul className="emulador-library-list">
                        {library.saves.map(entry => (
                          <li key={entry.path}>
                            <span className="emulador-library-name">{entry.name}<small>SAVE</small></span>
                            <span className="emulador-library-size">{formatBytes(entry.size)}</span>
                            <button type="button" className="hud-btn" disabled={loadingFile !== ''}
                              title={'Baixar ' + entry.name}
                              onClick={() => downloadSave(entry)}>
                              {loadingFile === entry.path
                                ? <LoaderCircle size={16} className="emulador-spin" />
                                : <Download size={16} />}
                              Baixar
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {library && library.covers.length > 0 && (
                    <p>COVERS: {library.covers.length} capa(s) — mesmo nome base da ROM entra no card dela automaticamente.</p>
                  )}
                </section>
              )}

              <ul className="emulador-tips">
                {system.cores.length > 1 && (
                  <li><b>Cores:</b> {system.cores.map(c => `${c.label} — ${c.hint}`).join('; ')}. Troque no menu lateral.</li>
                )}
                {system.tips.map(tip => <li key={tip}>{tip}</li>)}
                <li><b>Salvar:</b> estado salvo e save do jogo ficam neste aparelho, separados por ROM.</li>
              </ul>
            </div>
          )}

          {rom && (
            <div className="emulador-stage">
              <div className="emulador-169" ref={stageRef}>
                {loadError ? (
                  <div className="emulador-empty">
                    <TriangleAlert size={40} />
                    <h3>Não foi possível carregar o emulador</h3>
                    <p>O carregador do EmulatorJS (CDN oficial) não respondeu, ou o core não abriu esta ROM. Confira conexão, formato e exigências do {system.shortName} e tente de novo — sua ROM continua só no seu aparelho.</p>
                    <button type="button" className="primary emulador-pick"
                      onClick={() => { setLoadError(false); setSession(s => s + 1); }}>
                      <RotateCcw size={17} /> Tentar de novo
                    </button>
                  </div>
                ) : (
                  <iframe
                    key={session + ':' + core + ':' + rom.url + ':' + (bios?.url ?? '')}
                    ref={frameRef}
                    className="emulador-frame"
                    title={`${system.name} — ${rom.name}`}
                    srcDoc={buildEmulatorHtml({
                      gameUrl: rom.url,
                      gameName: rom.name,
                      gameId: gameIdFor(rom.name, rom.size, system.id),
                      core,
                      systemId: system.id,
                      biosUrl: bios?.url,
                      controls,
                    })}
                    allow="autoplay; fullscreen; gamepad"
                    allowFullScreen
                  />
                )}
              </div>
              <p className="emulador-note">
                {rom.fileName} · {formatBytes(rom.size)} · {coreLabel}{bios ? ` · BIOS ${bios.name}` : ''} ·
                rodando no seu aparelho, sem upload. Tela 16:9 sem distorcer o jogo.
              </p>
              {error && <p className="emulador-error" role="alert">{error}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
