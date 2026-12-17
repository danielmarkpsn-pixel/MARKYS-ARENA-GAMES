import { useCallback, useEffect, useRef, useState } from 'react';
import { FolderOpen, Library, LoaderCircle, Maximize, Play, RotateCcw, ShieldCheck, TriangleAlert, X } from 'lucide-react';
import GameHud from './GameHud';
import {
  ARCADE_CORES, buildEmulatorHtml, checkRomFile, gameIdFor, type ArcadeCore,
} from './emuladorConfig';

// Emulador Arcade (MAME/FBNeo): o jogador carrega a própria ROM (.zip) do
// aparelho e ela roda 100% no navegador dele, via EmulatorJS (CDN oficial,
// carregado só ao abrir). O arquivo vira blob URL local e é revogado ao
// trocar/sair. Exceção só do dono: admin vê a biblioteca privada dele
// (bucket R2 fechado, API só-admin) e o arquivo baixado vira o mesmo blob.
type LibraryRom = { name: string; size: number };

function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
}

export default function Emulador({ onBack, isAdmin = false }: { onBack: () => void; isAdmin?: boolean }) {
  const [core, setCore] = useState<ArcadeCore>('arcade');
  const [rom, setRom] = useState<{ name: string; size: number; url: string } | null>(null);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [session, setSession] = useState(0);
  const [library, setLibrary] = useState<LibraryRom[] | null>(null);
  const [libraryError, setLibraryError] = useState('');
  const [loadingRom, setLoadingRom] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const romUrlRef = useRef<string | null>(null);

  const revokeRom = useCallback(() => {
    if (romUrlRef.current) URL.revokeObjectURL(romUrlRef.current);
    romUrlRef.current = null;
  }, []);

  useEffect(() => revokeRom, [revokeRom]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const data = event.data as { type?: string } | null;
      if (data?.type === 'arena-emulador-erro') setLoadError(true);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    const check = checkRomFile(file.name, file.size);
    if (!check.ok) { setError(check.error); return; }
    revokeRom();
    const url = URL.createObjectURL(file);
    romUrlRef.current = url;
    setError('');
    setLoadError(false);
    setRom({ name: check.gameName, size: file.size, url });
    setSession(s => s + 1);
  };

  // Biblioteca privada: só admin busca a lista; jogador comum nem sabe dela.
  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    fetch('/api/emulador/roms')
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Não foi possível listar a biblioteca.');
        return data.roms as LibraryRom[];
      })
      .then(roms => { if (alive) setLibrary(roms); })
      .catch(err => { if (alive) setLibraryError(err instanceof Error ? err.message : 'Não foi possível listar a biblioteca.'); });
    return () => { alive = false; };
  }, [isAdmin]);

  const playFromLibrary = async (entry: LibraryRom) => {
    const check = checkRomFile(entry.name, entry.size);
    if (!check.ok) { setError(check.error); return; }
    setLoadingRom(entry.name);
    setError('');
    try {
      const res = await fetch('/api/emulador/roms/' + encodeURIComponent(entry.name));
      if (!res.ok) throw new Error('Não foi possível baixar a ROM da biblioteca.');
      const blob = await res.blob();
      revokeRom();
      const url = URL.createObjectURL(blob);
      romUrlRef.current = url;
      setLoadError(false);
      setRom({ name: check.gameName, size: blob.size, url });
      setSession(s => s + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível baixar a ROM da biblioteca.');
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

  return (
    <div className="game-screen emulador-screen">
      <GameHud title="Emulador Arcade" onBack={onBack}>
        <div className="level-switch" role="group" aria-label="Core do emulador">
          {ARCADE_CORES.map(c => (
            <button key={c.id} type="button" title={c.hint}
              className={core === c.id ? 'level active' : 'level'}
              aria-pressed={core === c.id}
              onClick={() => { setCore(c.id); setLoadError(false); setSession(s => s + 1); }}>
              {c.label}
            </button>
          ))}
        </div>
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

      <input ref={fileRef} type="file" accept=".zip,application/zip" hidden
        aria-label="Escolher ROM .zip do seu aparelho"
        onChange={e => pickFile(e.target.files?.[0])} />

      {!rom && (
        <div className="emulador-empty">
          <h3>Emulador Arcade (MAME/FBNeo)</h3>
          <p>Traga sua ROM: escolha o arquivo <b>.zip</b> do seu aparelho e jogue aqui mesmo.</p>
          <p className="emulador-privacy">
            <ShieldCheck size={16} /> A ROM roda 100% no seu navegador.
            {isAdmin
              ? ' A biblioteca abaixo é privada, só sua — jogador nenhum vê ou baixa dela.'
              : ' Nada é enviado nem hospedado pela Arena pra você — traga a sua ROM.'}
          </p>
          <button type="button" className="primary emulador-pick" onClick={() => fileRef.current?.click()}>
            <FolderOpen size={18} /> Escolher ROM (.zip)
          </button>
          {error && <p className="emulador-error" role="alert">{error}</p>}
          {isAdmin && (
            <section className="emulador-library" aria-label="Minha biblioteca privada">
              <h4><Library size={17} /> Minha biblioteca privada</h4>
              <p>Só você vê esta lista: são as ROMs da sua pasta privada, não um catálogo público. Toque numa pra jogar — ela baixa pro seu aparelho e roda local, igual à ROM escolhida do arquivo.</p>
              {libraryError && <p className="emulador-error" role="alert">{libraryError}</p>}
              {!library && !libraryError && <p>Carregando biblioteca…</p>}
              {library && library.length === 0 && (
                <p>Nenhuma ROM ainda. Suba os arquivos .zip pelo painel da Cloudflare, no bucket <code>markys-arena-roms</code> — o passo a passo está em <code>docs/emulador.md</code>.</p>
              )}
              {library && library.length > 0 && (
                <ul className="emulador-library-list">
                  {library.map(entry => {
                    const isBios = entry.name.toLowerCase() === 'neogeo.zip';
                    return (
                      <li key={entry.name}>
                        <span className="emulador-library-name">{entry.name}{isBios && <small>BIOS Neo Geo</small>}</span>
                        <span className="emulador-library-size">{formatSize(entry.size)}</span>
                        <button type="button" className="hud-btn" disabled={isBios || loadingRom !== ''}
                          title={isBios ? 'BIOS: acompanha os jogos Neo Geo, não roda sozinha' : 'Jogar ' + entry.name}
                          onClick={() => void playFromLibrary(entry)}>
                          {loadingRom === entry.name
                            ? <LoaderCircle size={16} className="emulador-spin" />
                            : <Play size={16} />}
                          {isBios ? 'BIOS' : 'Jogar'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
          <ul className="emulador-tips">
            <li><b>Core:</b> FBNeo é o padrão (CPS, Neo Geo, Sega, Konami); MAME 2003 é a alternativa pros clássicos antigos. Se um não abrir sua ROM, troque no topo e escolha o arquivo de novo.</li>
            <li><b>Nome do arquivo importa:</b> em arcade a ROM precisa manter o nome do set, ex.: <code>mslug.zip</code>, <code>kof98.zip</code>, <code>sf2.zip</code>. Jogos Neo Geo também pedem a BIOS <code>neogeo.zip</code> — sem ela o core não abre.</li>
            <li><b>Controles:</b> teclado (setas + teclas de ação, configurável no menu do emulador), controle USB/Bluetooth e botões de toque na tela no celular.</li>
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
              <p>O carregador do EmulatorJS (CDN oficial) não respondeu. Confira sua conexão e tente de novo — sua ROM continua só no seu aparelho.</p>
              <button type="button" className="primary emulador-pick"
                onClick={() => { setLoadError(false); setSession(s => s + 1); }}>
                <RotateCcw size={17} /> Tentar de novo
              </button>
            </div>
          ) : (
            <iframe
              key={session + ':' + core + ':' + rom.url}
              ref={frameRef}
              className="emulador-frame"
              title={'Emulador Arcade — ' + rom.name}
              srcDoc={buildEmulatorHtml({
                gameUrl: rom.url,
                gameName: rom.name,
                gameId: gameIdFor(rom.name, rom.size),
                core,
              })}
              allow="autoplay; fullscreen; gamepad"
              allowFullScreen
            />
          )}
          <p className="emulador-note">
            {rom.name}.zip · {core === 'arcade' ? 'FBNeo' : 'MAME 2003'} · rodando no seu aparelho,
            sem upload. Não abriu? Troque o core no topo ou confira o nome do arquivo.
          </p>
        </div>
      )}
    </div>
  );
}
