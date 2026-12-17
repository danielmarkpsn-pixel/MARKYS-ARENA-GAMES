import { useCallback, useEffect, useRef, useState } from 'react';
import { FolderOpen, Library, LoaderCircle, Maximize, Play, RotateCcw, ShieldCheck, TriangleAlert, X } from 'lucide-react';
import GameHud from './GameHud';
import {
  acceptFor, buildEmulatorHtml, checkBiosFile, checkRomFile, coreForFile,
  extensionsLabel, formatBytes, gameIdFor, isBiosFileName, systemById,
  type EmulatorSystemId,
} from './emuladorConfig';

// Emulador (Arcade MAME/FBNeo + sistemas Retrô): o jogador carrega a própria
// ROM do aparelho e ela roda 100% no navegador dele, via EmulatorJS (CDN
// oficial, carregado só ao abrir). O arquivo vira blob URL local e é revogado
// ao trocar/sair. Exceção só do dono: admin vê a biblioteca privada dele
// (bucket R2 fechado, API só-admin, filtrada por sistema) e o arquivo baixado
// vira o mesmo blob. As EXIGÊNCIAS do sistema (BIOS, formatos, tamanho,
// peso, aparelho, controles) ficam visíveis antes de escolher qualquer ROM.
type LibraryRom = { name: string; size: number };

export default function Emulador({ onBack, isAdmin = false, systemId = 'arcade' }: {
  onBack: () => void; isAdmin?: boolean; systemId?: EmulatorSystemId;
}) {
  const system = systemById(systemId);
  const [core, setCore] = useState(system.cores[0].id);
  const [rom, setRom] = useState<{ name: string; fileName: string; size: number; url: string } | null>(null);
  const [bios, setBios] = useState<{ name: string; url: string } | null>(null);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [session, setSession] = useState(0);
  const [library, setLibrary] = useState<LibraryRom[] | null>(null);
  const [libraryError, setLibraryError] = useState('');
  const [loadingRom, setLoadingRom] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const biosRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const romUrlRef = useRef<string | null>(null);
  const biosUrlRef = useRef<string | null>(null);

  const revokeRom = useCallback(() => {
    if (romUrlRef.current) URL.revokeObjectURL(romUrlRef.current);
    romUrlRef.current = null;
  }, []);
  const revokeBios = useCallback(() => {
    if (biosUrlRef.current) URL.revokeObjectURL(biosUrlRef.current);
    biosUrlRef.current = null;
  }, []);

  useEffect(() => () => { revokeRom(); revokeBios(); }, [revokeRom, revokeBios]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const data = event.data as { type?: string } | null;
      if (data?.type === 'arena-emulador-erro') setLoadError(true);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const startRom = (fileName: string, size: number, blob: Blob) => {
    const check = checkRomFile(fileName, size, system.id);
    if (!check.ok) { setError(check.error); return false; }
    revokeRom();
    const url = URL.createObjectURL(blob);
    romUrlRef.current = url;
    setError('');
    setLoadError(false);
    setCore(coreForFile(system, fileName));
    setRom({ name: check.gameName, fileName, size, url });
    setSession(s => s + 1);
    return true;
  };

  const pickFile = (file: File | undefined) => {
    if (file) startRom(file.name, file.size, file);
  };

  const pickBios = (file: File | undefined) => {
    if (!file) return;
    const check = checkBiosFile(file.name, file.size);
    if (!check.ok) { setError(check.error); return; }
    revokeBios();
    const url = URL.createObjectURL(file);
    biosUrlRef.current = url;
    setError('');
    setBios({ name: file.name, url });
    setSession(s => s + 1);
  };

  // Biblioteca privada: só admin busca a lista do sistema; jogador comum
  // nem sabe dela.
  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    fetch('/api/emulador/roms?system=' + encodeURIComponent(system.id))
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Não foi possível listar a biblioteca.');
        return data.roms as LibraryRom[];
      })
      .then(roms => { if (alive) setLibrary(roms); })
      .catch(err => { if (alive) setLibraryError(err instanceof Error ? err.message : 'Não foi possível listar a biblioteca.'); });
    return () => { alive = false; };
  }, [isAdmin, system.id]);

  const downloadFromLibrary = async (entry: LibraryRom): Promise<Blob> => {
    const path = system.id === 'arcade'
      ? '/api/emulador/roms/' + encodeURIComponent(entry.name)
      : '/api/emulador/roms/' + system.id + '/' + encodeURIComponent(entry.name);
    const res = await fetch(path);
    if (!res.ok) throw new Error('Não foi possível baixar da biblioteca.');
    return res.blob();
  };

  const playFromLibrary = async (entry: LibraryRom) => {
    setLoadingRom(entry.name);
    setError('');
    try {
      const blob = await downloadFromLibrary(entry);
      startRom(entry.name, blob.size, blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível baixar a ROM da biblioteca.');
    } finally {
      setLoadingRom('');
    }
  };

  const biosFromLibrary = async (entry: LibraryRom) => {
    setLoadingRom(entry.name);
    setError('');
    try {
      const blob = await downloadFromLibrary(entry);
      const check = checkBiosFile(entry.name, blob.size);
      if (!check.ok) { setError(check.error); return; }
      revokeBios();
      const url = URL.createObjectURL(blob);
      biosUrlRef.current = url;
      setBios({ name: entry.name, url });
      setSession(s => s + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível baixar a BIOS da biblioteca.');
    } finally {
      setLoadingRom('');
    }
  };

  const closeRom = () => {
    revokeRom();
    setRom(null);
    setLoadError(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const fullscreen = () => {
    frameRef.current?.requestFullscreen?.().catch(() => {});
  };

  const coreLabel = system.cores.find(c => c.id === core)?.label ?? core;
  const folderHint = system.folder ? `na pasta ${system.folder}/ do bucket` : 'na raiz do bucket';

  return (
    <div className="game-screen emulador-screen">
      <GameHud title={system.name} onBack={onBack}>
        {system.cores.length > 1 && (
          <div className="level-switch" role="group" aria-label="Core do emulador">
            {system.cores.map(c => (
              <button key={c.id} type="button" title={c.hint}
                className={core === c.id ? 'level active' : 'level'}
                aria-pressed={core === c.id}
                onClick={() => { setCore(c.id); setLoadError(false); setSession(s => s + 1); }}>
                {c.label}
              </button>
            ))}
          </div>
        )}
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

      <input ref={fileRef} type="file" accept={acceptFor(system)} hidden
        aria-label={`Escolher ROM de ${system.shortName} do seu aparelho`}
        onChange={e => pickFile(e.target.files?.[0])} />
      <input ref={biosRef} type="file" accept=".bin" hidden
        aria-label="Escolher BIOS do seu aparelho"
        onChange={e => pickBios(e.target.files?.[0])} />

      {!rom && (
        <div className="emulador-empty">
          <h3>{system.name}</h3>
          <p>{system.subtitle}. Traga sua ROM: escolha o arquivo do seu aparelho e jogue aqui mesmo.</p>
          <p className="emulador-privacy">
            <ShieldCheck size={16} /> A ROM roda 100% no seu navegador.
            {isAdmin
              ? ' A biblioteca abaixo é privada, só sua — jogador nenhum vê ou baixa dela.'
              : ' Nada é enviado nem hospedado pela Arena pra você — traga a sua ROM.'}
          </p>

          <section className="emulador-requirements" aria-label={`Exigências do ${system.shortName}`}>
            <h4>Exigências do {system.shortName}</h4>
            <dl>
              <div><dt>BIOS</dt><dd><b>{system.bios.label}.</b> {system.bios.note}</dd></div>
              <div><dt>Formatos aceitos</dt><dd>{extensionsLabel(system)} — até {formatBytes(system.maxBytes)} por arquivo.</dd></div>
              <div><dt>Peso / performance</dt><dd>{system.performance}</dd></div>
              <div><dt>Aparelho recomendado</dt><dd>{system.device}</dd></div>
              <div><dt>Controles</dt><dd>{system.controls}</dd></div>
            </dl>
          </section>

          {!system.playable && (
            <p className="emulador-error" role="alert">
              <TriangleAlert size={16} /> {system.unavailableNote}
            </p>
          )}

          {system.playable && (
            <div className="emulador-actions">
              <button type="button" className="primary emulador-pick" onClick={() => fileRef.current?.click()}>
                <FolderOpen size={18} /> Escolher ROM ({extensionsLabel(system)})
              </button>
              {system.bios.localUpload && (
                <button type="button" className="secondary emulador-pick" onClick={() => biosRef.current?.click()}>
                  <FolderOpen size={18} /> {bios ? `BIOS: ${bios.name}` : 'BIOS (opcional, .bin)'}
                </button>
              )}
            </div>
          )}
          {error && <p className="emulador-error" role="alert">{error}</p>}

          {isAdmin && (
            <section className="emulador-library" aria-label="Minha biblioteca privada">
              <h4><Library size={17} /> Minha biblioteca privada — {system.shortName}</h4>
              <p>Só você vê esta lista: são as ROMs da sua pasta privada ({folderHint}), não um catálogo público.
                {system.playable
                  ? ' Toque numa pra jogar — ela baixa pro seu aparelho e roda local, igual à ROM escolhida do arquivo.'
                  : ' Sem core disponível, por enquanto é só a sua pasta guardada aqui.'}</p>
              {libraryError && <p className="emulador-error" role="alert">{libraryError}</p>}
              {!library && !libraryError && <p>Carregando biblioteca…</p>}
              {library && library.length === 0 && (
                <p>Nenhuma ROM de {system.shortName} ainda. Suba os arquivos pelo painel da Cloudflare, no bucket <code>markys-arena-roms</code> {folderHint} — o passo a passo está em <code>docs/emulador.md</code>.</p>
              )}
              {library && library.length > 0 && (
                <ul className="emulador-library-list">
                  {library.map(entry => {
                    const isBios = isBiosFileName(system, entry.name);
                    const canBios = isBios && system.bios.localUpload;
                    return (
                      <li key={entry.name}>
                        <span className="emulador-library-name">{entry.name}{isBios && <small>BIOS</small>}</span>
                        <span className="emulador-library-size">{formatBytes(entry.size)}</span>
                        <button type="button" className="hud-btn"
                          disabled={loadingRom !== '' || (isBios && !canBios) || (!isBios && !system.playable)}
                          title={isBios
                            ? (canBios ? 'Usar como BIOS' : 'BIOS: acompanha os jogos, não roda sozinha')
                            : (system.playable ? 'Jogar ' + entry.name : 'Sem core disponível ainda')}
                          onClick={() => void (canBios ? biosFromLibrary(entry) : playFromLibrary(entry))}>
                          {loadingRom === entry.name
                            ? <LoaderCircle size={16} className="emulador-spin" />
                            : <Play size={16} />}
                          {isBios ? (canBios ? 'Usar BIOS' : 'BIOS') : 'Jogar'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          <ul className="emulador-tips">
            {system.cores.length > 1 && (
              <li><b>Cores:</b> {system.cores.map(c => `${c.label} — ${c.hint}`).join('; ')}. Troque no topo se precisar.</li>
            )}
            {system.tips.map(tip => <li key={tip}>{tip}</li>)}
            <li><b>Salvar:</b> estado salvo e save do jogo ficam neste aparelho, separados por ROM.</li>
          </ul>
        </div>
      )}

      {rom && (
        <div className="emulador-stage">
          {loadError ? (
            <div className="emulador-empty">
              <TriangleAlert size={40} />
              <h3>Não foi possível carregar o emulador</h3>
              <p>O carregador do EmulatorJS (CDN oficial) não respondeu, ou o core não abriu esta ROM. Confira sua conexão, o formato e as exigências do {system.shortName} (BIOS, tamanho, aparelho) e tente de novo — sua ROM continua só no seu aparelho.</p>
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
              })}
              allow="autoplay; fullscreen; gamepad"
              allowFullScreen
            />
          )}
          <p className="emulador-note">
            {rom.fileName} · {coreLabel}{bios ? ` · BIOS ${bios.name}` : ''} · rodando no seu aparelho,
            sem upload. Não abriu? Confira as exigências do {system.shortName}: {system.bios.label.toLowerCase()},
            formatos {extensionsLabel(system)}.
          </p>
        </div>
      )}
    </div>
  );
}
