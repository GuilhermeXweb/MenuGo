import { useEffect, useState } from "react";

type ApiStatus = "checking" | "online" | "offline";

export default function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/health", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Health check failed with HTTP ${response.status}`);
        }
        return response.json();
      })
      .then(() => setApiStatus("online"))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setApiStatus("offline");
      });

    return () => controller.abort();
  }, []);

  const statusLabel = {
    checking: "Verificando conexao",
    online: "API conectada",
    offline: "API indisponivel",
  }[apiStatus];

  return (
    <main className="min-h-screen overflow-hidden bg-[#101116] text-white">
      <div className="ambient ambient-one" aria-hidden="true" />
      <div className="ambient ambient-two" aria-hidden="true" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col px-6 py-7 sm:px-10 lg:px-16">
        <header className="flex items-center justify-between">
          <a className="flex items-center gap-3" href="/" aria-label="MenuGo, inicio">
            <span className="brand-mark" aria-hidden="true">
              M
            </span>
            <span className="text-xl font-semibold tracking-tight">menugo</span>
          </a>
          <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white/60 sm:inline-flex">
            PREPARANDO SEU RESTAURANTE
          </span>
        </header>

        <section className="grid flex-1 items-center gap-14 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20">
          <div className="max-w-2xl">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-violet-300/15 bg-violet-300/[0.07] px-3.5 py-2 text-sm text-violet-200">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-300" />
              Uma nova forma de servir
            </div>
            <h1 className="text-5xl font-semibold leading-[1.08] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
              Seu restaurante,
              <br />
              <span className="headline-gradient">em sintonia.</span>
            </h1>
            <p className="mt-7 max-w-lg text-base leading-7 text-white/55 sm:text-lg sm:leading-8">
              Cardapio, pedidos e cozinha conectados em uma experiencia simples
              para sua equipe e seus clientes.
            </p>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.045] px-4 py-3 text-sm text-white/70">
                <span
                  className={`status-dot ${apiStatus === "online" ? "status-online" : ""} ${apiStatus === "offline" ? "status-offline" : ""}`}
                />
                {statusLabel}
              </div>
              <span className="text-sm text-white/35">Estrutura inicial pronta</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-lg">
            <div className="dashboard-card rounded-3xl border border-white/10 bg-[#18191f]/90 p-5 shadow-2xl shadow-black/30 sm:p-7">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-white/45">Visao geral</p>
                  <h2 className="mt-1 text-lg font-medium">Seu espaco de trabalho</h2>
                </div>
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-300/10 text-violet-200">
                  <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
                    <path d="M4 13h6V4H4v9Zm0 7h6v-4H4v4Zm10 0h6v-9h-6v9Zm0-16v4h6V4h-6Z" fill="currentColor" />
                  </svg>
                </div>
              </div>

              <div className="mt-7 grid grid-cols-2 gap-3">
                <div className="metric-tile">
                  <span className="metric-icon bg-violet-300/10 text-violet-200">01</span>
                  <span className="mt-5 block text-sm text-white/45">Cardapio digital</span>
                  <span className="mt-1 block text-base font-medium">Pronto para montar</span>
                </div>
                <div className="metric-tile">
                  <span className="metric-icon bg-emerald-300/10 text-emerald-200">02</span>
                  <span className="mt-5 block text-sm text-white/45">Pedidos por mesa</span>
                  <span className="mt-1 block text-base font-medium">Fluxo conectado</span>
                </div>
              </div>

              <div className="mt-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-white/75">Progresso do projeto</span>
                  <span className="text-xs text-violet-200">Etapa 1 de 7</span>
                </div>
                <div className="mt-4 flex gap-1.5" aria-label="Etapa 1 de 7">
                  <span className="progress-segment progress-active" />
                  {Array.from({ length: 6 }, (_, index) => (
                    <span className="progress-segment" key={index} />
                  ))}
                </div>
                <p className="mt-3 text-xs leading-5 text-white/40">
                  Preparacao, estrutura e configuracao inicial.
                </p>
              </div>
            </div>

            <div className="floating-note absolute -bottom-5 -left-5 hidden items-center gap-3 rounded-2xl border border-white/10 bg-[#202127] px-4 py-3 shadow-xl sm:flex">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-300/10 text-amber-200">
                <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
                  <path d="M12 3.5 14.6 9l6.1.8-4.5 4.3 1.1 6-5.3-2.9-5.3 2.9 1.1-6-4.5-4.3L9.4 9 12 3.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
              </span>
              <span>
                <span className="block text-xs text-white/40">Feito para</span>
                <span className="mt-0.5 block text-sm font-medium">simplificar a operacao</span>
              </span>
            </div>
          </div>
        </section>

        <footer className="flex flex-col gap-2 border-t border-white/[0.07] py-5 text-xs text-white/35 sm:flex-row sm:items-center sm:justify-between">
          <span>MenuGo — tecnologia a servico da hospitalidade.</span>
          <span>Workspace de desenvolvimento</span>
        </footer>
      </div>
    </main>
  );
}
