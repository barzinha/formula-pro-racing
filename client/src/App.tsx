import { useEffect, useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { api, type ApiResponse } from "./api";
import heroRaceImg from "./assets/hero-race.jpg";
import podiumPartyImg from "./assets/podium-party.jpg";
import pitGarageImg from "./assets/pit-garage.jpg";
import type { Actions } from "../../server/src/actions";
import type { GameState, Team, Driver, RaceRecord, RaceResultRow, Compound, FlagState, WeatherCondition, WeatherForecast, RaceWeatherSummary } from "../../server/src/game";

type State = GameState;
type Catalog = ApiResponse<typeof api, "getCatalog">["catalog"];
type Creation = {
  fund: number;
  colors: string[];
  countries: string[];
  principals: { id: string; name: string; rating: number; salary: number }[];
  engineers: { id: string; name: string; rating: number; salary: number }[];
  engineSuppliers: { id: string; name: string; power: number; fee: number }[];
  tireBrands: { id: string; name: string; grip: number; durability: number }[];
  driverPool: { id: string; name: string; code: string; nationality: string; age: number; pace: number; racecraft: number; consistency: number; salary: number }[];
};

const FIELDS = actionFields<typeof Actions>();

/* Modo aberto, sem conta (para testes): o jogo abre direto na carreira,
   sem tela de login. A carreira fica salva no servidor e é a mesma para
   quem abrir — ideal para testar; o login volta na publicação. */

const money = (v: number) => `US$ ${v.toFixed(1).replace(".", ",")} mi`;
// Cronometragem real, em milésimos de segundo
const fmtLapTime = (sec: number) => { const m = Math.floor(sec / 60); const s = sec - m * 60; return `${m}:${s.toFixed(3).padStart(6, "0")}`; };
const fmtRaceTime = (sec: number) => { const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); const s = sec % 60; return `${h}:${String(m).padStart(2, "0")}:${s.toFixed(3).padStart(6, "0")}`; };
const fmtGap = (sec: number) => `+${sec.toFixed(3)}`;
const upgradeCost = (cur: number) => Math.round((3 + Math.max(0, cur - 70) * 0.45) * 10) / 10;
const facilitiesCost = (cur: number) => Math.round((5 + Math.max(0, cur - 65) * 0.5) * 10) / 10;

function Bar({ value, color }: { value: number; color?: string }) {
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--border)]">
      <div className="h-full rounded-full" style={{ width: `${value}%`, background: color ?? "var(--accent)" }} />
    </div>
  );
}

function PosBadge({ pos }: { pos: number }) {
  const bg = pos === 1 ? "var(--accent2)" : pos === 2 ? "#c0c6ce" : pos === 3 ? "#cd7f32" : "var(--surface2)";
  const fg = pos <= 3 ? "#14161a" : "var(--text)";
  return (
    <span className="font-display tabular inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-lg font-bold" style={{ background: bg, color: fg }}>
      {pos}
    </span>
  );
}


/* ---------------- Chuva, safety car e bandeiras (visual) ---------------- */
const TIRE_UI: Record<Compound, { letter: string; label: string; color: string }> = {
  soft: { letter: "S", label: "macio", color: "#e10600" },
  medium: { letter: "M", label: "médio", color: "#ffd60a" },
  hard: { letter: "H", label: "duro", color: "#f2f3f5" },
  intermediate: { letter: "I", label: "intermediário", color: "#00c853" },
  wet: { letter: "W", label: "chuva extrema", color: "#2979ff" },
};
function TireBadge({ compound }: { compound: Compound }) {
  const t = TIRE_UI[compound];
  return (
    <span title={`Pneu ${t.label}`} aria-label={`Pneu ${t.label}`}
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
      style={{ border: `2.5px solid ${t.color}`, color: "var(--text)", background: "var(--surface2)" }}>
      {t.letter}
    </span>
  );
}
const FLAG_UI: Record<FlagState, { label: string; bg: string; fg: string }> = {
  green: { label: "🟢 Bandeira verde", bg: "#0a7d3b", fg: "#ffffff" },
  yellow: { label: "🟡 Bandeira amarela", bg: "#ffd60a", fg: "#14161a" },
  double_yellow: { label: "🟡🟡 Amarela dupla — fiscais na pista", bg: "#ffb300", fg: "#14161a" },
  virtual_safety_car: { label: "🟠 SAFETY CAR VIRTUAL (VSC)", bg: "#ff7a00", fg: "#14161a" },
  safety_car: { label: "🟠 SAFETY CAR NA PISTA", bg: "#ff7a00", fg: "#14161a" },
  red: { label: "🔴 BANDEIRA VERMELHA — corrida interrompida", bg: "#c10500", fg: "#ffffff" },
  chequered: { label: "🏁 Bandeira quadriculada", bg: "#f2f3f5", fg: "#14161a" },
};
const CONDITION_UI: Record<WeatherCondition, string> = {
  dry: "☀️ Pista seca", damp: "🌦️ Pista úmida", wet: "🌧️ Pista molhada", heavy_rain: "⛈️ Chuva forte",
};
function RainOverlay({ intensity }: { intensity: number }) {
  if (intensity < 24) return null;
  const drops = Array.from({ length: intensity >= 72 ? 42 : 26 }, (_, i) => ({
    left: (i * 37.7) % 100, delay: (i % 9) * 0.11, dur: 0.65 + (i % 5) * 0.09,
  }));
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {drops.map((d, i) => (
        <span key={i} className="rain-drop" style={{ left: `${d.left}%`, animationDelay: `${d.delay}s`, animationDuration: `${d.dur}s` }} />
      ))}
    </div>
  );
}
function WeatherSummaryChips({ weather }: { weather: RaceWeatherSummary }) {
  const chips: string[] = [weather.headline];
  if (weather.rainLaps > 0) chips.push(`🌧️ ${weather.rainLaps} volta(s) de pista molhada`);
  if (weather.safetyCars > 0) chips.push(`🟠 Safety car ${weather.safetyCars}x`);
  if (weather.virtualSafetyCars > 0) chips.push(`🟠 VSC ${weather.virtualSafetyCars}x`);
  if (weather.yellowFlags > 0) chips.push(`🟡 Amarela ${weather.yellowFlags}x`);
  if (weather.redFlags > 0) chips.push(`🔴 Vermelha ${weather.redFlags}x`);
  if (weather.neutralizedLaps > 0) chips.push(`⏸️ ${weather.neutralizedLaps} volta(s) neutralizada(s)`);
  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <span key={c} className="rounded-full bg-[var(--surface2)] px-2.5 py-1 text-xs font-bold">{c}</span>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-[var(--dim)]">{weather.summary} Previsão era de {weather.forecastRainChance}% de chuva.</p>
    </div>
  );
}
function ForecastCard({ forecast, compound, onApply }: {
  forecast: WeatherForecast; compound: Compound; onApply: (c: Compound) => void;
}) {
  const rec = TIRE_UI[forecast.recommendedCompound];
  return (
    <section aria-label="Previsão do tempo para a corrida" className="relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface2)] p-3.5">
      <RainOverlay intensity={forecast.rainChance >= 55 ? 60 : 0} />
      <div className="relative">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-lg font-bold uppercase">Previsão do tempo</h3>
          <span className="font-display tabular text-2xl font-bold" style={{ color: forecast.rainChance >= 45 ? "#6cb2ff" : "var(--accent2)" }}>
            🌧️ {forecast.rainChance}% <span className="text-sm font-semibold text-[var(--dim)]">de chuva</span>
          </span>
        </div>
        <p className="mt-0.5 text-sm font-semibold">{forecast.headline}</p>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--border)]" role="img" aria-label={`Chance de chuva de ${forecast.rainChance} por cento`}>
          <div className="h-full rounded-full" style={{ width: `${forecast.rainChance}%`, background: "linear-gradient(90deg, #6cb2ff, #2979ff)" }} />
        </div>
        <p className="tabular mt-2 text-xs text-[var(--dim)]">
          🌡️ Ar {forecast.tempC}°C • pista {forecast.trackTempC}°C • 💧 umidade {forecast.humidity}% • 💨 vento {forecast.windKmh} km/h
        </p>
        <p className="mt-1.5 text-sm text-[var(--dim)]">{forecast.summary}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-sm">
            <TireBadge compound={forecast.recommendedCompound} />
            Pneu sugerido na largada: <strong>{rec.label}</strong>
          </span>
          {compound !== forecast.recommendedCompound && (
            <button aria-label={`Usar pneu ${rec.label} sugerido pela previsão`} onClick={() => onApply(forecast.recommendedCompound)}
              className="font-display rounded-lg px-3 py-1.5 text-base font-bold uppercase text-[var(--on-accent)]" style={{ background: "var(--accent)" }}>
              Usar o sugerido
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------- SETUP ------------------------------- */

function SetupScreen() {
  const catalogQ = useQuery({ queryKey: ["catalog"], queryFn: () => api.getCatalog({}) });
  const [mode, setMode] = useState<"create" | "pick">("create");
  const catalog = catalogQ.data?.catalog as Catalog | undefined;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-10">
      <div className="flag-strip mt-4 rounded-sm" aria-hidden="true" />
      <div className="pro-shadow relative mt-4 overflow-hidden rounded-2xl border border-[var(--border)]">
        <img src={pitGarageImg} alt="Garagem da equipe com o carro no cavalete e engenheiros analisando a telemetria nas telas" className="h-44 w-full object-cover sm:h-56" />
        <div className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(180deg, transparent 45%, rgb(0 0 0 / 0.55))" }} aria-hidden="true" />
      </div>
      <div className="pt-6">
        <p className="font-display text-sm font-semibold tracking-[0.25em] text-[var(--accent)]">FORMULA PRO RACING • MODO CARREIRA</p>
        <h1 className="font-display mt-1 text-5xl font-bold uppercase leading-none">A F1 cresceu: 15 construtores</h1>
        <p className="mt-2 text-sm text-[var(--dim)]">
          O grid expandiu para <strong className="text-[var(--text)]">15 equipes e 30 carros</strong> — e abriu uma vaga para uma equipe nova: a sua.
          Crie a sua do zero (pilotos, chefe de equipe, engenheiro, fabricante de motor e pneus) ou assuma um dos 15 construtores.
          São <strong className="text-[var(--text)]">30 GPs por temporada</strong> — incluindo as 500 Milhas de Indianápolis como etapa especial — com treinos livres, classificação, Sprints em etapas selecionadas, patrocinadores financiando a equipe, pintura do carro personalizável e Fórmula 2 e 3 em paralelo. Você ainda pode criar os seus próprios GPs e incluí-los no calendário.
          A carreira dura <strong className="text-[var(--text)]">quantas temporadas você quiser</strong>: os pilotos envelhecem, se aposentam e dão lugar a uma nova geração de novatos fictícios, de vários países, que sobe da base ano após ano.
        </p>
      </div>

      {catalogQ.isPending && <p className="mt-8 text-sm text-[var(--dim)]">Carregando o grid…</p>}
      {catalogQ.error && <p className="mt-8 text-sm text-[var(--bad)]">Falha ao carregar as equipes. Recarregue a página.</p>}

      {catalog && (
        <>
          <p className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm">
            <span aria-hidden="true">🔓 </span><strong>Modo aberto para testes:</strong>
            <span className="text-[var(--dim)]"> sem conta e sem senha — é só montar sua equipe e jogar.</span>
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2" role="group" aria-label="Como começar a carreira">
            {([["create", "✦ Criar minha equipe"], ["pick", "Assumir uma equipe"]] as const).map(([id, label]) => (
              <button key={id} aria-label={label} onClick={() => setMode(id)}
                className="font-display rounded-lg py-2.5 text-lg font-bold uppercase"
                style={{ background: mode === id ? "var(--accent)" : "var(--surface2)", color: mode === id ? "#fff" : "var(--dim)" }}>
                {label}
              </button>
            ))}
          </div>
          {mode === "create" ? <CreateTeamForm creation={catalog.creation as Creation} /> : <TeamPicker catalog={catalog} />}
        </>
      )}
      <p className="mt-4 text-center text-xs text-[var(--dim)]">Equipes e pilotos são fictícios, inspirados no grid real. O jogo está aberto para testes, sem conta: a carreira fica salva aqui e você continua de onde parou ao abrir de novo.</p>
      <p className="mt-2 text-center text-xs text-[var(--dim)]">Desenvolvido por <strong className="text-[var(--text)]">Barzola</strong></p>
    </div>
  );
}

function TeamPicker({ catalog }: { catalog: Catalog }) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState("");
  const newGame = useMutation({
    mutationFn: async (teamId: string) => await api.newGame({ teamId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
    onError: (e) => setError(e instanceof Error ? e.message : "Não foi possível começar a carreira."),
  });
  const teams = (catalog.teams ?? []) as (Team & { overall: number; drivers: { id: string; name: string; code: string; pace: number; age: number }[] })[];
  const difficulty = (overall: number) => (overall >= 90 ? "Favorita ao título" : overall >= 83 ? "Briga por pódios" : overall >= 78 ? "Meio de pelotão" : "Projeto de reconstrução");

  return (
    <div>
      <div className="mt-5 space-y-3">
        {teams.map((t, i) => {
          const active = selected === t.id;
          return (
            <button
              key={t.id}
              aria-label={`Selecionar ${t.name}`}
              onClick={() => setSelected(t.id)}
              className="w-full rounded-xl border p-4 text-left transition-colors"
              style={{
                background: "var(--surface)",
                borderColor: active ? t.color : "var(--border)",
                borderWidth: active ? 2 : 1,
              }}
            >
              <div className="flex items-start gap-3">
                <span className="font-display tabular text-2xl font-bold text-[var(--dim)]">{String(i + 1).padStart(2, "0")}</span>
                <span className="mt-1 h-10 w-2 shrink-0 rounded-full" style={{ background: t.color }} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-display text-2xl font-bold uppercase leading-none">{t.name}</h2>
                    <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: t.color }}>{difficulty(t.overall)}</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--dim)]">{t.country} • Caixa inicial {money(t.budget)} • Motor {t.engineSupplier} • Pneus {t.tireBrand}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="w-20 text-xs text-[var(--dim)]">Carro {t.overall}</span>
                    <Bar value={t.overall} color={t.color} />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    {t.drivers.map((d) => (
                      <span key={d.id} className="text-sm">
                        <strong>{d.code}</strong> <span className="text-[var(--dim)]">{d.name} • Ritmo {d.pace}</span>
                      </span>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--dim)]">Chefe: {t.principalName} • Engenheiro-chefe: {t.engineerName}</p>
                  <div className="mt-2 grid grid-cols-4 gap-2 text-center text-xs">
                    {([["Aero", t.car.aero], ["Motor", t.car.engine], ["Chassi", t.car.chassis], ["Conf.", t.car.reliability]] as const).map(([label, v]) => (
                      <div key={label} className="rounded-md bg-[var(--surface2)] px-1 py-1.5">
                        <div className="font-display tabular text-base font-bold leading-none">{v}</div>
                        <div className="mt-0.5 text-[var(--dim)]">{label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {error && <p className="mt-4 text-sm text-[var(--bad)]">{error}</p>}
      <button
        aria-label="Começar carreira com a equipe selecionada"
        disabled={!selected || newGame.isPending}
        onClick={() => selected && newGame.mutate(selected)}
        className="font-display mt-5 w-full rounded-xl py-3.5 text-xl font-bold uppercase tracking-wide text-white disabled:opacity-40"
        style={{ background: "var(--accent)" }}
      >
        {newGame.isPending ? "Montando o box…" : selected ? "Assinar e ir para o box →" : "Selecione uma equipe acima"}
      </button>
    </div>
  );
}

/* --------------------------- CRIAR MINHA EQUIPE --------------------------- */

function PickRow({ active, onClick, title, meta, right, ariaLabel }: {
  active: boolean; onClick: () => void; title: string; meta: string; right: string; ariaLabel: string;
}) {
  return (
    <button aria-label={ariaLabel} onClick={onClick}
      className="flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left"
      style={{ borderColor: active ? "var(--accent2)" : "var(--border)", background: active ? "var(--surface2)" : "transparent", borderWidth: active ? 2 : 1 }}>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="block text-xs text-[var(--dim)]">{meta}</span>
      </span>
      <span className="font-display tabular shrink-0 text-base font-bold">{right}</span>
    </button>
  );
}

function CreateTeamForm({ creation }: { creation: Creation }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [short, setShort] = useState("");
  const [color, setColor] = useState(creation.colors[0] ?? "#E10600");
  const [country, setCountry] = useState("Brasil");
  const [driver1, setDriver1] = useState("");
  const [driver2, setDriver2] = useState("");
  const [principalId, setPrincipalId] = useState("");
  const [engineerId, setEngineerId] = useState("");
  const [engineId, setEngineId] = useState("");
  const [tireId, setTireId] = useState("");
  const [error, setError] = useState("");

  const create = useMutation({
    mutationFn: async () => await api.createCustomTeam({
      name, short, color, country,
      driverIds: [driver1, driver2],
      principalId, engineerId, engineSupplierId: engineId, tireBrandId: tireId,
    }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
    onError: (e) => setError(e instanceof Error ? e.message : "Não foi possível fundar a equipe."),
  });

  const pool = [...creation.driverPool].sort((a, b) => b.pace - a.pace);
  const d1 = pool.find((d) => d.id === driver1);
  const d2 = pool.find((d) => d.id === driver2);
  const principal = creation.principals.find((p) => p.id === principalId);
  const engineer = creation.engineers.find((e) => e.id === engineerId);
  const engine = creation.engineSuppliers.find((e) => e.id === engineId);
  const tire = creation.tireBrands.find((t) => t.id === tireId);
  const totalCost = Math.round(((d1?.salary ?? 0) + (d2?.salary ?? 0) + (principal?.salary ?? 0) + (engineer?.salary ?? 0) + (engine?.fee ?? 0)) * 10) / 10;
  const remaining = Math.round((creation.fund - totalCost) * 10) / 10;
  const ready = name.trim().length >= 3 && short.trim().length >= 2 && !!d1 && !!d2 && driver1 !== driver2 && !!principal && !!engineer && !!engine && !!tire && remaining >= 0;

  const sectionTitle = "font-display mt-5 text-xl font-bold uppercase";
  const hint = "text-xs text-[var(--dim)]";

  return (
    <div>
      <p className="mt-4 text-sm text-[var(--dim)]">
        Você recebe um <strong className="text-[var(--text)]">investimento de {money(creation.fund)}</strong> para fundar a equipe.
        Pilotos, comando e o contrato de motor saem desse fundo — o que sobrar vira o caixa inicial da temporada.
        Sua equipe entra no lugar da Australiana GP e estreia com um carro de meio de pelotão (aero 75, chassi 75), com o motor da fabricante escolhida.
      </p>

      <h3 className={sectionTitle}>1 • Identidade</h3>
      <div className="mt-2 grid grid-cols-[1fr_92px] gap-2">
        <div>
          <label htmlFor="team-name" className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Nome da equipe</label>
          <input id="team-name" {...FIELDS.createCustomTeam.name} value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Raposa Racing" className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base" />
        </div>
        <div>
          <label htmlFor="team-short" className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Sigla</label>
          <input id="team-short" {...FIELDS.createCustomTeam.short} value={short} onChange={(e) => setShort(e.target.value.toUpperCase())}
            placeholder="RAP" className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base uppercase" />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="team-country" className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">País da sede</label>
          <select id="team-country" value={country} onChange={(e) => setCountry(e.target.value)} aria-label="País da sede da equipe"
            className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base">
            {creation.countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Cor oficial</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Cor oficial da equipe">
            {creation.colors.map((c) => (
              <button key={c} aria-label={`Cor ${c}`} onClick={() => setColor(c)}
                className="h-9 w-9 rounded-lg border-2" style={{ background: c, borderColor: color === c ? "var(--text)" : "transparent" }} />
            ))}
          </div>
        </div>
      </div>

      <h3 className={sectionTitle}>2 • Pilotos</h3>
      <p className={hint}>Livres no mercado e os dois da equipe que cede a vaga. O salário do 1º ano sai do fundo.</p>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {([["driver1", "Piloto 1", driver1, setDriver1, driver2], ["driver2", "Piloto 2", driver2, setDriver2, driver1]] as const).map(([id, label, value, setter, other]) => (
          <div key={id}>
            <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">{label}</label>
            <select id={id} value={value} onChange={(e) => setter(e.target.value)} aria-label={label}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base">
              <option value="">Selecione…</option>
              {pool.filter((d) => d.id !== other).map((d) => (
                <option key={d.id} value={d.id}>{d.name} — ritmo {d.pace} • {money(d.salary)}/ano</option>
              ))}
            </select>
            {value && (() => { const d = pool.find((x) => x.id === value); return d ? <p className="mt-1 text-xs text-[var(--dim)]">{d.nationality} • {d.age} anos • disputa {d.racecraft} • regularidade {d.consistency}</p> : null; })()}
          </div>
        ))}
      </div>

      <h3 className={sectionTitle}>3 • Chefe de equipe (manager)</h3>
      <p className={hint}>Gestão alta executa melhor as corridas: pit stops, ordens e leitura de prova.</p>
      <div className="mt-2 space-y-2">
        {[...creation.principals].sort((a, b) => b.rating - a.rating).map((p) => (
          <PickRow key={p.id} ariaLabel={`Chefe de equipe ${p.name}`} active={principalId === p.id} onClick={() => setPrincipalId(p.id)}
            title={p.name} meta={`Gestão ${p.rating}`} right={`${money(p.salary)}/ano`} />
        ))}
      </div>

      <h3 className={sectionTitle}>4 • Engenheiro-chefe</h3>
      <p className={hint}>Um engenheiro afiado soma ritmo e reduz quebras dos dois carros.</p>
      <div className="mt-2 space-y-2">
        {[...creation.engineers].sort((a, b) => b.rating - a.rating).map((e) => (
          <PickRow key={e.id} ariaLabel={`Engenheiro-chefe ${e.name}`} active={engineerId === e.id} onClick={() => setEngineerId(e.id)}
            title={e.name} meta={`Engenharia ${e.rating}`} right={`${money(e.salary)}/ano`} />
        ))}
      </div>

      <h3 className={sectionTitle}>5 • Fabricante de motor</h3>
      <p className={hint}>A potência da fabricante vira o atributo Motor do seu carro. Contrato anual pago do fundo na fundação.</p>
      <div className="mt-2 space-y-2">
        {[...creation.engineSuppliers].sort((a, b) => b.power - a.power).map((e) => (
          <PickRow key={e.id} ariaLabel={`Fabricante de motor ${e.name}`} active={engineId === e.id} onClick={() => setEngineId(e.id)}
            title={e.name} meta={`Potência ${e.power}`} right={`${money(e.fee)}/ano`} />
        ))}
      </div>

      <h3 className={sectionTitle}>6 • Marca de pneus</h3>
      <p className={hint}>Aderência dá tempo de volta; durabilidade evita desgaste e abandonos. Sem custo de contrato.</p>
      <div className="mt-2 space-y-2">
        {creation.tireBrands.map((t) => (
          <PickRow key={t.id} ariaLabel={`Pneus ${t.name}`} active={tireId === t.id} onClick={() => setTireId(t.id)}
            title={t.name} meta={`Aderência ${t.grip} • Durabilidade ${t.durability}`} right="incluso" />
        ))}
      </div>

      <div className="sticky bottom-3 mt-6 rounded-xl border-2 p-4" style={{ borderColor: remaining < 0 ? "var(--bad)" : "var(--accent2)", background: "var(--surface)" }}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span className="text-[var(--dim)]">Investimento {money(creation.fund)} − pacote {money(totalCost)}</span>
          <span className="font-display tabular text-2xl font-bold" style={{ color: remaining < 0 ? "var(--bad)" : "var(--good)" }}>
            Caixa inicial: {money(Math.max(0, remaining))}
          </span>
        </div>
        {remaining < 0 && <p className="mt-1 text-sm text-[var(--bad)]">O pacote passa do investimento em {money(-remaining)}. Troque alguma peça por uma mais barata.</p>}
        {error && <p className="mt-1 text-sm text-[var(--bad)]">{error}</p>}
        <button
          aria-label="Fundar minha equipe e começar a carreira"
          disabled={!ready || create.isPending}
          onClick={() => create.mutate()}
          className="font-display mt-3 w-full rounded-xl py-3.5 text-xl font-bold uppercase tracking-wide text-white disabled:opacity-40"
          style={{ background: "var(--accent)" }}
        >
          {create.isPending ? "Registrando na FIA…" : ready ? `Fundar a ${name.trim()} →` : "Complete as 6 etapas acima"}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------- CAREER ------------------------------- */

type Tab = "geral" | "classificacao" | "equipe" | "pintura" | "patrocinios" | "mercado" | "base" | "calendario";

export function App() {
  const stateQ = useQuery({
    queryKey: ["state"],
    queryFn: () => api.getState({}),
  });
  const state = (stateQ.data?.state ?? null) as State | null;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {stateQ.isPending ? (
        <p className="px-4 py-16 text-center text-sm text-[var(--dim)]">Abrindo o paddock…</p>
      ) : stateQ.error ? (
        <p className="px-4 py-16 text-center text-sm text-[var(--bad)]">Falha ao carregar sua carreira. Recarregue a página.</p>
      ) : !state ? (
        <SetupScreen />
      ) : (
        <Career state={state} />
      )}
    </div>
  );
}

function Career({ state }: { state: State }) {
  const [tab, setTab] = useState<Tab>("geral");
  const team = state.teams.find((t) => t.id === state.playerTeamId) ?? state.teams[0]!;
  const seasonOver = state.round >= state.calendar.length;
  const nextRace = seasonOver ? null : state.calendar[state.round] ?? null;
  const myDrivers = state.drivers.filter((d) => d.teamId === team.id);
  const teamPos = [...state.teams].sort((a, b) => b.points - a.points).findIndex((t) => t.id === team.id) + 1;

  const tabs: { id: Tab; label: string }[] = [
    { id: "geral", label: "Visão geral" },
    { id: "classificacao", label: "Classificação" },
    { id: "equipe", label: "Equipe & carro" },
    { id: "pintura", label: "Pintura do carro" },
    { id: "patrocinios", label: state.sponsorOffers.length ? `Patrocínios (${state.sponsorOffers.length})` : "Patrocínios" },
    { id: "mercado", label: "Mercado" },
    { id: "base", label: "Categorias de base" },
    { id: "calendario", label: "Calendário" },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl pb-28">
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg)]/95 pt-safe shadow-[0_10px_28px_rgb(0_0_0/0.35)] backdrop-blur">
        <div className="h-1.5 w-full" style={{ background: `linear-gradient(90deg, ${team.color} 0%, var(--accent2) 55%, ${team.color} 100%)` }} />
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[24px] font-bold uppercase leading-tight tracking-wide">{team.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-[var(--dim)]">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: team.color }} aria-hidden="true" />
              Temporada {state.season} • {seasonOver ? "Temporada encerrada" : `Etapa ${state.round + 1} de ${state.calendar.length}`} • {teamPos}º nos Construtores ({team.points} pts)
            </p>
          </div>
          <div className="text-right">
            <div className="font-display tabular text-xl font-bold leading-none" style={{ color: team.budget < 8 ? "var(--bad)" : "var(--good)" }}>{money(team.budget)}</div>
            <div className="mt-0.5 text-xs text-[var(--dim)]">caixa da equipe</div>
            <div className="mt-1 text-xs text-[var(--dim)]">
              <span aria-hidden="true">🔓 </span>Modo aberto • sem conta
            </div>
          </div>
        </div>
        <nav aria-label="Seções da carreira" className="flex flex-wrap gap-1 px-3 pb-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              aria-label={t.label}
              onClick={() => setTab(t.id)}
              className="font-display shrink-0 rounded-full border px-3.5 py-1.5 text-base font-semibold uppercase tracking-wide"
              style={{
                background: tab === t.id ? "var(--accent)" : "var(--surface2)",
                color: tab === t.id ? "#fff" : "var(--dim)",
                borderColor: tab === t.id ? "transparent" : "var(--border)",
                boxShadow: tab === t.id ? "0 6px 16px rgb(225 6 0 / 0.35)" : undefined,
              }}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="px-4 pt-4">
        <div key={tab} className="tab-enter">
        {tab === "geral" && <Overview state={state} team={team} myDrivers={myDrivers} nextRace={nextRace} seasonOver={seasonOver} goTab={setTab} />}
        {tab === "classificacao" && <Standings state={state} />}
        {tab === "equipe" && <TeamPanel state={state} team={team} myDrivers={myDrivers} />}
        {tab === "pintura" && <LiveryPanel state={state} team={team} />}
        {tab === "patrocinios" && <SponsorsPanel state={state} team={team} />}
        {tab === "mercado" && <Market state={state} team={team} myDrivers={myDrivers} />}
        {tab === "base" && <JuniorsPanel state={state} team={team} />}
        {tab === "calendario" && <CalendarPanel state={state} />}
        </div>
      </main>
      <div className="flag-strip mx-4 mt-8 rounded-sm opacity-70" aria-hidden="true" />
      <p className="mt-3 px-4 text-center text-xs text-[var(--dim)]">Desenvolvido por <strong className="text-[var(--text)]">Barzola</strong></p>
    </div>
  );
}

/* ------------------------------- CORRIDA AO VIVO ------------------------------- */

function LiveRacePanel({ state, team, onFinished }: { state: State; team: Team; onFinished: () => void }) {
  const queryClient = useQueryClient();
  const live = state.liveRace!;
  const [lap, setLap] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [error, setError] = useState("");
  const total = live.totalLaps;
  const finished = lap >= total;

  useEffect(() => { setLap(1); setPlaying(true); }, [live.round, live.season]);
  useEffect(() => {
    if (!playing || finished) return;
    const t = setInterval(() => setLap((l) => Math.min(total, l + 1)), 3000 / speed);
    return () => clearInterval(t);
  }, [playing, speed, finished, total]);

  const finish = useMutation({
    mutationFn: async () => await api.finishLiveRace({}),
    onSuccess: () => { onFinished(); queryClient.invalidateQueries({ queryKey: ["state"] }); },
    onError: (e) => setError(e instanceof Error ? e.message : "Falha ao encerrar a corrida."),
  });

  const snap = live.laps[Math.max(0, Math.min(total, lap) - 1)] ?? live.laps[0];
  const driverOf = (id: string) => state.drivers.find((d) => d.id === id);
  const teamOf = (id: string | null) => state.teams.find((t) => t.id === id);
  const inRace = new Set(snap?.order ?? []);
  const outDrivers = state.drivers.filter((d) => d.teamId && !inRace.has(d.id) && lap > 1);
  const feed = live.events.filter((e) => e.lap <= lap).slice(-40).reverse();
  const leader = snap?.order[0] ? driverOf(snap.order[0]) : null;
  // Volta mais rápida até esta volta, direto da cronometragem (a volta de
  // largada não conta: é volta de saída parada, bem mais lenta).
  let bestCode = "";
  let bestTime = Number.POSITIVE_INFINITY;
  let bestLapNum = 0;
  for (const s of live.laps.slice(0, lap)) {
    if (s.lap < 2) continue;
    if (s.flag && s.flag !== "green") continue; // volta sob bandeira não conta
    s.order.forEach((id, i) => {
      const lt = s.lapTimes[i];
      if (lt !== undefined && lt < bestTime) {
        const d = driverOf(id);
        if (d) { bestTime = lt; bestCode = d.code; bestLapNum = s.lap; }
      }
    });
  }
  const sprintTop = live.computed.record.sprint?.results.slice(0, 3) ?? null;
  const sprintMine = live.computed.record.sprint?.results.filter((r) => r.teamId === team.id).reduce((s, r) => s + r.points, 0) ?? 0;
  const flag: FlagState = snap?.flag ?? (finished ? "chequered" : "green");
  const flagUi = FLAG_UI[flag];
  const wetness = snap?.wetness ?? 0;
  const condition: WeatherCondition = snap?.weather ?? "dry";
  const neutralized = flag !== "green" && flag !== "chequered";
  // Aviso de box: quem está parando nesta volta e quais carros do jogador o
  // muro já chamou para a próxima. Corridas salvas antes deste aviso não têm
  // pitStops na volta; nesse caso, recupera dos eventos de box do feed.
  const pitIdsForLap = (targetLap: number): string[] => {
    const targetSnap = live.laps[targetLap - 1];
    if (targetSnap?.pitStops) return targetSnap.pitStops;
    const pitTexts = live.events.filter((e) => e.lap === targetLap && e.kind === "pit").map((e) => e.text);
    return state.drivers
      .filter((d) => pitTexts.some((text) => new RegExp(`\\b${d.code}\\b`).test(text)))
      .map((d) => d.id);
  };
  const driversByIds = (ids: string[]) => ids.flatMap((id) => {
    const driver = driverOf(id);
    return driver ? [driver] : [];
  });
  const currentPitIds = pitIdsForLap(lap);
  const nextPitIds = lap < total ? pitIdsForLap(lap + 1) : [];
  const currentPitDrivers = driversByIds(currentPitIds);
  const myCurrentPitDrivers = currentPitDrivers.filter((d) => d.teamId === team.id);
  const otherCurrentPitDrivers = currentPitDrivers.filter((d) => d.teamId !== team.id);
  const myNextPitDrivers = driversByIds(nextPitIds).filter((d) => d.teamId === team.id);
  const showPitAlert = currentPitDrivers.length > 0 || myNextPitDrivers.length > 0;
  const compoundForPit = (driverId: string, targetLap: number): Compound => {
    const targetSnap = live.laps[targetLap - 1];
    const idx = targetSnap?.order.indexOf(driverId) ?? -1;
    return (idx >= 0 ? targetSnap?.compounds?.[idx] : undefined) ?? "medium";
  };

  return (
    <section className="overflow-hidden rounded-xl border-2 bg-[var(--surface)]" style={{ borderColor: "var(--accent)" }}>
      <div className="p-4 pb-0">
        <p className="font-display flex items-center gap-2 text-sm font-semibold tracking-[0.25em]" style={{ color: "var(--accent)" }}>
          <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full" style={{ background: "var(--accent)" }} /> AO VIVO • ETAPA {live.round}
        </p>
        <h2 className="font-display mt-1 text-4xl font-bold uppercase leading-none">{live.gp}</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">{live.circuit} — {live.country}{live.special ? " • ★ etapa especial no oval" : ""}{live.sprintWeekend ? " • fim de semana Sprint" : ""}</p>
        <p className="tabular mt-0.5 text-xs text-[var(--dim)]">Circuito de {live.circuitKm.toFixed(3).replace(".", ",")} km • volta de referência ≈ {fmtLapTime(live.baseLapTime)} • cronometragem em milésimos</p>
        <div className={`relative mt-3 overflow-hidden rounded-xl px-3.5 py-2.5 ${neutralized ? "flag-alert" : ""}`}
          style={{ background: flagUi.bg, color: flagUi.fg }} role="status" aria-label={`${flagUi.label}. ${CONDITION_UI[condition]}, pista ${wetness}% molhada`}>
          <RainOverlay intensity={wetness} />
          <div className="relative flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="font-display text-xl font-bold uppercase leading-none">{flagUi.label}</span>
            <span className="tabular text-sm font-semibold">{CONDITION_UI[condition]} • pista {wetness}% molhada</span>
          </div>
          <div className="relative mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: "rgb(0 0 0 / 0.25)" }}>
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${wetness}%`, background: "#bfe0ff" }} />
          </div>
          <p className="relative mt-1 text-xs font-medium opacity-90">
            {flag === "safety_car" ? "Pelotão reagrupado atrás do safety car — gaps encolhem, parada nos boxes fica barata e retardatários recuperam a volta."
              : flag === "virtual_safety_car" ? "Todos no ritmo de delta do VSC — gaps preservados, sem ultrapassagem."
              : flag === "red" ? "Corrida interrompida: carros no pit lane até a direção de prova liberar a relargada."
              : flag === "yellow" || flag === "double_yellow" ? "Trecho neutralizado: reduza, sem ultrapassar até a bandeira verde."
              : wetness >= 38 ? "Pista molhada: intermediário ou chuva extrema manda — slick aqui é aquaplanagem na certa."
              : wetness >= 16 ? "Pista úmida e escorregadia: o pneu certo vale segundos por volta."
              : "Pista seca e bandeira verde: ritmo total liberado."}
          </p>
        </div>
        {showPitAlert && (
          <div className="flag-alert mt-2.5 overflow-hidden rounded-xl border-2 px-3.5 py-3"
            style={{ background: "#ffd60a", borderColor: "#14161a", color: "#14161a" }}
            role="status" aria-live="polite"
            aria-label={myNextPitDrivers.length > 0
              ? `Aviso de box: ${myNextPitDrivers.map((d) => d.name).join(" e ")} entra nos boxes na próxima volta, volta ${lap + 1}`
              : `Box nesta volta: ${currentPitDrivers.map((d) => d.code).join(", ")}`}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <p className="font-display text-2xl font-bold uppercase leading-none">
                {myNextPitDrivers.length > 0 ? "📻 Aviso de box — BOX, BOX!" : myCurrentPitDrivers.length > 1 ? "🔧 Seus carros no box agora!" : myCurrentPitDrivers.length === 1 ? "🔧 Seu carro no box agora!" : "🔧 Box nesta volta"}
              </p>
              <span className="font-display rounded-md bg-[#14161a] px-2 py-0.5 text-base font-bold uppercase text-[#ffd60a]">
                {myNextPitDrivers.length > 0 ? `Volta ${lap + 1}` : `Volta ${lap}`}
              </span>
            </div>
            <div className="mt-2 space-y-1.5 text-sm font-semibold">
              {myNextPitDrivers.map((d) => (
                <p key={`next-${d.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>📻 <strong>{d.code} — {d.name}</strong> entra nos boxes na <strong>próxima volta</strong>. Equipe a postos!</span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold uppercase">
                    Pneu que entra <TireBadge compound={compoundForPit(d.id, lap + 1)} /> {TIRE_UI[compoundForPit(d.id, lap + 1)].label}
                  </span>
                </p>
              ))}
              {myCurrentPitDrivers.map((d) => (
                <p key={`current-${d.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>🔧 <strong>{d.code} — {d.name}</strong> está parando nos boxes <strong>nesta volta</strong>.</span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold uppercase">
                    Pneu novo <TireBadge compound={compoundForPit(d.id, lap)} /> {TIRE_UI[compoundForPit(d.id, lap)].label}
                  </span>
                </p>
              ))}
              {otherCurrentPitDrivers.length > 0 && (
                <p>🔧 Também no box nesta volta: <strong>{otherCurrentPitDrivers.map((d) => d.code).join(", ")}</strong>.</p>
              )}
            </div>
          </div>
        )}
        {sprintTop && (
          <p className="mt-1.5 text-xs text-[var(--dim)]">Sprint já disputada: 🏆 {sprintTop[0]?.driverCode} • sua equipe somou {sprintMine} pts (entram no campeonato ao encerrar o GP).</p>
        )}
        <div className="mt-3 flex items-end justify-between gap-3">
          <div>
            <div className="font-display tabular text-4xl font-bold leading-none">Volta {lap}<span className="text-xl text-[var(--dim)]">/{total}</span></div>
            <p className="mt-1 text-xs text-[var(--dim)]">{finished ? "Bandeira quadriculada!" : leader ? `Líder: ${leader.name} (${leader.code})` : ""}</p>
            <p className="tabular mt-0.5 text-xs text-[var(--dim)]">
              Tempo de corrida: <span className="font-semibold text-[var(--text)]">{fmtRaceTime(snap?.times[0] ?? 0)}</span>
              {bestLapNum > 0 && <> • ⚡ mais rápida: <span className="font-semibold text-[var(--text)]">{bestCode} {fmtLapTime(bestTime)}</span> (volta {bestLapNum})</>}
            </p>
          </div>
          <div className="flex shrink-0 gap-1.5" role="group" aria-label="Velocidade da transmissão">
            {[0.5, 1, 2, 4].map((v) => (
              <button key={v} aria-label={`Velocidade ${String(v).replace(".", ",")}x`} onClick={() => { setSpeed(v); setPlaying(true); }}
                className="font-display rounded-lg px-2.5 py-1.5 text-base font-bold"
                style={{ background: speed === v && playing ? "var(--accent)" : "var(--surface2)", color: speed === v && playing ? "#fff" : "var(--dim)" }}>
                {String(v).replace(".", ",")}x
              </button>
            ))}
          </div>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--border)]">
          <div className="h-full rounded-full transition-all duration-300" style={{ width: `${(lap / total) * 100}%`, background: "var(--accent)" }} />
        </div>
        <div className="mt-3 flex gap-2">
          {!finished && (
            <button aria-label={playing ? "Pausar a corrida ao vivo" : "Continuar a corrida ao vivo"} onClick={() => setPlaying(!playing)}
              className="font-display flex-1 rounded-xl py-3 text-xl font-bold uppercase text-white" style={{ background: "var(--accent)" }}>
              {playing ? "⏸ Pausar" : "▶ Continuar"}
            </button>
          )}
          <button aria-label="Encerrar a corrida e aplicar o resultado" disabled={finish.isPending} onClick={() => finish.mutate()}
            className="font-display flex-1 rounded-xl py-3 text-xl font-bold uppercase disabled:opacity-50"
            style={{ background: finished ? "var(--accent)" : "var(--surface2)", color: finished ? "#fff" : "var(--text)" }}>
            {finish.isPending ? "Aplicando…" : finished ? "🏁 Ver resultado final" : "⏩ Pular para o resultado"}
          </button>
        </div>
        {error && <p className="mt-2 text-sm text-[var(--bad)]">{error}</p>}
      </div>

      <div className="grid gap-0 md:grid-cols-[1.5fr_1fr]">
        <div className="p-4">
          <h3 className="font-display text-lg font-bold uppercase">Torre de tempos</h3>
          <div className="tabular mt-1.5 flex items-center gap-2 px-2.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--dim)]">
            <span className="w-7 shrink-0 text-right">P</span>
            <span className="w-1.5 shrink-0" />
            <span className="w-10 shrink-0 whitespace-nowrap">Piloto</span>
            <span className="min-w-0 flex-1">Equipe</span>
            <span className="w-8 shrink-0 whitespace-nowrap text-center">Pneu</span>
            <span className="w-[4.4rem] shrink-0 text-right">Última volta</span>
            <span className="w-[5.6rem] shrink-0 text-right">Gap</span>
          </div>
          <div className="mt-1 overflow-hidden rounded-lg border border-[var(--border)]">
            {(snap?.order ?? []).map((id, i) => {
              const d = driverOf(id);
              if (!d) return null;
              const t = teamOf(d.teamId);
              const mine = d.teamId === team.id;
              const gap = snap?.gaps[i] ?? 0;
              // Retardatário: atraso maior que uma volta inteira = tomou volta
              // do líder; a torre mostra "+N volta(s)", não segundos. Corridas
              // salvas antes desta atualização não têm lapsDown: calcula do gap.
              const lapsDown = snap?.lapsDown?.[i] ?? (live.baseLapTime > 0 ? Math.floor(gap / live.baseLapTime) : 0);
              const inPit = currentPitIds.includes(id);
              const pitNext = mine && nextPitIds.includes(id);
              return (
                <div key={id} className="tabular flex items-center gap-2 border-b border-[var(--border)] px-2.5 py-1.5 text-sm last:border-0"
                  style={inPit
                    ? { background: "color-mix(in srgb, #ffd60a 24%, transparent)", boxShadow: "inset 3px 0 0 #ffd60a" }
                    : pitNext
                      ? { background: "color-mix(in srgb, #ffd60a 13%, transparent)", boxShadow: "inset 3px 0 0 #ffd60a" }
                      : mine ? { background: "color-mix(in srgb, var(--accent) 12%, transparent)" } : undefined}>
                  <span className="w-7 shrink-0 text-right font-bold">{i + 1}</span>
                  <span className="h-5 w-1.5 shrink-0 rounded-full" style={{ background: t?.color ?? "var(--border)" }} />
                  <span className="w-10 shrink-0 font-bold">{d.code}</span>
                  <span className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-[var(--dim)]">
                    <span className="min-w-0 truncate">{t?.short} {mine ? "★" : ""}</span>
                    {inPit && <span className="font-display shrink-0 rounded bg-[#ffd60a] px-1.5 py-0.5 text-[11px] font-bold uppercase leading-none text-[#14161a]">BOX</span>}
                    {pitNext && <span className="font-display shrink-0 rounded border border-[#ffd60a] px-1.5 py-0.5 text-[11px] font-bold uppercase leading-none" style={{ color: "var(--accent2)" }}>BOX →</span>}
                  </span>
                  <span className="flex w-8 shrink-0 justify-center"><TireBadge compound={snap?.compounds?.[i] ?? "medium"} /></span>
                  <span className="w-[4.4rem] shrink-0 text-right text-xs text-[var(--dim)]">{flag === "red" || (snap?.lapTimes[i] ?? 0) <= 0 ? "—" : fmtLapTime(snap?.lapTimes[i] ?? 0)}</span>
                  <span className="w-[5.6rem] shrink-0 text-right font-semibold">{i === 0 ? <span className="text-xs">{fmtRaceTime(snap?.times[0] ?? 0)}</span> : lapsDown > 0 ? <span style={{ color: "#6cb2ff" }}>+{lapsDown} volta{lapsDown > 1 ? "s" : ""}</span> : fmtGap(gap)}</span>
                </div>
              );
            })}
            {outDrivers.map((d) => (
              <div key={d.id} className="tabular flex items-center gap-2 border-b border-[var(--border)] px-2.5 py-1.5 text-sm opacity-50 last:border-0">
                <span className="w-7 shrink-0 text-right font-bold">—</span>
                <span className="h-5 w-1.5 shrink-0 rounded-full bg-[var(--border)]" />
                <span className="w-10 shrink-0 font-bold">{d.code}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-[var(--dim)]">{teamOf(d.teamId)?.short}</span>
                <span className="w-8 shrink-0" />
                <span className="w-[4.4rem] shrink-0" />
                <span className="w-[5.6rem] shrink-0 text-right font-bold text-[var(--bad)]">OUT</span>
              </div>
            ))}
          </div>
        </div>
        <div className="border-t border-[var(--border)] p-4 md:border-l md:border-t-0">
          <h3 className="font-display text-lg font-bold uppercase">Acontecendo na pista</h3>
          <ul className="mt-1.5 space-y-1.5 text-sm">
            {feed.length === 0 && <li className="text-[var(--dim)]">Os carros estão saindo para a volta de apresentação…</li>}
            {feed.map((e, i) => (
              <li key={`${e.lap}-${i}`} className={`rounded-lg bg-[var(--surface2)] px-2.5 py-2 ${e.kind === "pit_warning" ? "font-semibold" : ""}`}
                style={{
                  borderLeft: `3px solid ${e.kind === "pit_warning" || e.kind === "pit" ? "#ffd60a" : e.kind === "safety" ? "#ff7a00" : e.kind === "flag" ? "#ffd60a" : e.kind === "weather" ? "#2979ff" : e.kind === "dnf" ? "var(--bad)" : i === 0 && lap > 1 ? "var(--accent)" : "transparent"}`,
                  background: e.kind === "pit_warning"
                    ? "color-mix(in srgb, #ffd60a 22%, var(--surface2))"
                    : e.kind === "pit"
                      ? "color-mix(in srgb, #ffd60a 12%, var(--surface2))"
                      : undefined,
                }}>
                <span className="tabular mr-1.5 text-xs font-bold text-[var(--dim)]">V{e.lap}</span>{e.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="px-4 pb-4">
        <WeekendDetails record={live.computed.record} playerTeamId={team.id} defaultOpen hideWeather />
      </div>
      <p className="border-t border-[var(--border)] px-4 py-2.5 text-xs text-[var(--dim)]">Aviso de box: uma volta antes da parada dos seus carros, o banner amarelo chama <strong className="text-[var(--text)]">“BOX, BOX!”</strong> no rádio; na volta da parada, o banner e a torre marcam <strong className="text-[var(--text)]">BOX</strong> em quem está parando. Chuva, safety car e bandeiras: a pista molha e seca volta a volta (barra azul no banner) e o pneu de cada carro aparece na torre — <strong className="text-[var(--text)]">S</strong> macio, <strong className="text-[var(--text)]">M</strong> médio, <strong className="text-[var(--text)]">H</strong> duro, <strong className="text-[var(--text)]">I</strong> intermediário (verde) e <strong className="text-[var(--text)]">W</strong> chuva extrema (azul). Acidente chama bandeira amarela, VSC ou safety car (pelotão reagrupado, parada barata, retardatário recupera a volta); chuva forte demais interrompe a prova com bandeira vermelha até a relargada em bandeira verde. Cronometragem real: cada volta é cronometrada em milésimos a partir do comprimento oficial do circuito — a torre mostra a última volta de cada carro, o gap para o líder e o tempo total de prova correndo. Quem fica mais de uma volta inteira atrás do líder vira retardatário: toma bandeira azul, o feed avisa e a torre passa a mostrar “+1 volta” (ou mais) no lugar dos segundos, como na F1 de verdade. Se sair da tela, a corrida fica salva e você retoma da volta 1 ao voltar — ou pula direto para o resultado.</p>
    </section>
  );
}

/* ---------------------------- FESTA DO PÓDIO ----------------------------
   Cerimônia que abre logo depois que a corrida termina: degraus do pódio
   com os 3 primeiros, chuva de confetes nas cores do vencedor e spray de
   champanhe no degrau mais alto. Quando a vitória (ou um pódio) é da
   equipe do jogador, a festa é maior e o título comemora junto. */
function PodiumCelebration({ record, playerTeamId, teams, onClose }: {
  record: RaceRecord; playerTeamId: string; teams: Team[]; onClose: () => void;
}) {
  const [burst, setBurst] = useState(0);
  const top3 = [...record.results].filter((r) => !r.dnf).sort((a, b) => a.pos - b.pos).slice(0, 3);
  const winner = top3[0];
  if (!winner) return null;
  const colorOf = (id: string) => teams.find((t) => t.id === id)?.color ?? "var(--border)";
  const winnerColor = colorOf(winner.teamId);
  const myWin = winner.teamId === playerTeamId;
  const myPodium = top3.filter((r) => r.teamId === playerTeamId);
  const headline = myWin
    ? `Vitória da sua equipe no ${record.gp}!`
    : myPodium.length > 0
      ? `Sua equipe no pódio do ${record.gp}!`
      : `${winner.driverName} vence o ${record.gp}`;
  const subline = myWin
    ? `${winner.driverName} (${winner.teamShort}) cruzou em primeiro e levantou o troféu — champanhe pra todo lado no pódio!`
    : myPodium.length > 0
      ? `${myPodium.map((r) => `${r.driverName} em ${r.pos}º`).join(" e ")} — sua equipe subiu no pódio e entrou na festa do champanhe.`
      : `Cerimônia do pódio: os três primeiros comemoram com o tradicional banho de champanhe.`;

  // Confetes determinísticos (semente fixa por explosão): cores do vencedor,
  // dourado, prata e o amarelo de destaque do jogo.
  const pieces = (() => {
    let seed = 987654321 + burst * 7919;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const colors = [winnerColor, "#ffd60a", "#f5c542", "#e8eaed", "#ffffff", "var(--accent)"];
    return Array.from({ length: myWin ? 90 : 60 }, (_, i) => ({
      left: rnd() * 100,
      delay: rnd() * 2.8,
      dur: 3 + rnd() * 2.4,
      w: 5 + rnd() * 6,
      h: 8 + rnd() * 8,
      color: colors[i % colors.length] ?? "#ffd60a",
      round: rnd() > 0.65,
    }));
  })();
  // Gotas do spray de champanhe do vencedor.
  const drops = (() => {
    let seed = 246813579 + burst * 104729;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    return Array.from({ length: 26 }, () => ({
      dx: Math.round((rnd() - 0.5) * 190),
      dy: -Math.round(46 + rnd() * 92),
      size: 3 + rnd() * 5,
      delay: rnd() * 1.6,
      dur: 1.1 + rnd() * 0.9,
    }));
  })();

  const medal = ["🥇", "🥈", "🥉"];
  // Ordem visual dos degraus: 2º à esquerda, 1º no centro (mais alto), 3º à direita.
  const steps = [top3[1], top3[0], top3[2]].filter((r): r is RaceResultRow => !!r);
  const stepH = (pos: number) => (pos === 1 ? "h-32" : pos === 2 ? "h-24" : "h-[4.5rem]");

  return (
    <section aria-label={`Festa do pódio do ${record.gp}`} className="party-pop relative overflow-hidden rounded-xl border-2 bg-[var(--surface)]" style={{ borderColor: "var(--accent2)" }}>
      <img src={podiumPartyImg} alt="Pilotos comemorando no pódio com troféu erguido, banho de champanhe e chuva de confetes" className="h-36 w-full object-cover object-top sm:h-44" />
      {/* Chuva de confetes */}
      <div key={burst} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {pieces.map((p, i) => (
          <span key={i} className="confetti-piece" style={{
            left: `${p.left}%`, width: p.w, height: p.h, background: p.color,
            borderRadius: p.round ? "50%" : 2,
            animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`,
          }} />
        ))}
      </div>

      <div className="relative p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold tracking-[0.25em]" style={{ color: "var(--accent2)" }}>
              🍾 FESTA DO PÓDIO • {record.gp.toUpperCase()}
            </p>
            <h3 className="font-display mt-1 text-3xl font-bold uppercase leading-tight">
              <span aria-hidden="true" className="trophy-bounce mr-1">🏆</span> {headline}
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">{subline}</p>
          </div>
          <button aria-label="Fechar a festa do pódio" onClick={onClose}
            className="font-display shrink-0 rounded-lg bg-[var(--surface2)] px-3 py-1.5 text-base font-bold uppercase">
            Fechar ✕
          </button>
        </div>

        {/* Degraus do pódio */}
        <div className="mt-5 flex items-end justify-center gap-2 sm:gap-3" role="list" aria-label="Os três primeiros colocados no pódio">
          {steps.map((r) => {
            const mine = r.teamId === playerTeamId;
            return (
              <div key={r.driverId} role="listitem" className="podium-rise flex w-full max-w-44 flex-col items-center" style={{ animationDelay: r.pos === 1 ? "0.05s" : r.pos === 2 ? "0.2s" : "0.35s" }}>
                <div className="relative flex flex-col items-center px-1 text-center">
                  {r.pos === 1 && (
                    <span aria-hidden="true" className="pointer-events-none absolute -top-9 left-1/2 h-2 w-2 -translate-x-1/2">
                      {drops.map((d, i) => (
                        <span key={i} className="spray-drop" style={{
                          width: d.size, height: d.size, background: "#ffe9a8",
                          "--dx": `${d.dx}px`, "--dy": `${d.dy}px`,
                          animationDelay: `${d.delay}s`, animationDuration: `${d.dur}s`,
                        } as CSSProperties} />
                      ))}
                    </span>
                  )}
                  <span aria-hidden="true" className="text-3xl leading-none">{r.pos === 1 ? "🍾" : medal[r.pos - 1]}</span>
                  <span className="font-display mt-1 text-2xl font-bold leading-none">{r.driverCode}</span>
                  <span className="mt-0.5 max-w-full truncate text-xs font-semibold">{r.driverName}{mine ? " ★" : ""}</span>
                  <span className="text-[11px] text-[var(--dim)]">{r.teamShort} • +{r.points} pts{r.fastestLap ? " • ⚡ volta rápida" : ""}</span>
                </div>
                <div className={`mt-2 flex w-full items-start justify-center rounded-t-lg border-t-4 pt-1.5 ${stepH(r.pos)}`}
                  style={{ background: "var(--surface2)", borderColor: colorOf(r.teamId) }}>
                  <span className="font-display text-3xl font-bold" style={{ color: r.pos === 1 ? "var(--accent2)" : "var(--dim)" }}>{r.pos}</span>
                </div>
              </div>
            );
          })}
        </div>

        <button aria-label="Comemorar de novo: repetir a chuva de confetes e o champanhe" onClick={() => setBurst((b) => b + 1)}
          className="font-display mt-4 w-full rounded-xl py-3 text-xl font-bold uppercase text-white"
          style={{ background: "var(--accent)" }}>
          🎉 Comemorar de novo
        </button>
        <p className="mt-2 text-center text-xs text-[var(--dim)]">A festa do pódio abre sozinha a cada corrida encerrada — vitória sua ou não, os três primeiros sempre comemoram.</p>
      </div>
    </section>
  );
}

/* ------------------------------- OVERVIEW ------------------------------- */

function Overview({ state, team, myDrivers, nextRace, seasonOver, goTab }: {
  state: State; team: Team; myDrivers: Driver[]; nextRace: State["calendar"][number] | null; seasonOver: boolean; goTab: (t: Tab) => void;
}) {
  const queryClient = useQueryClient();
  const [compound, setCompound] = useState<Compound>("medium");
  const [stops, setStops] = useState<1 | 2>(1);
  const [aggression, setAggression] = useState<"conservative" | "balanced" | "aggressive">("balanced");
  const [error, setError] = useState("");
  const [justRaced, setJustRaced] = useState(false);
  const [partyClosedFor, setPartyClosedFor] = useState("");
  const [reviewClosedFor, setReviewClosedFor] = useState(-1);

  const sim = useMutation({
    mutationFn: async () => await api.startLiveRace({ strategy: { compound, stops, aggression } }),
    onSuccess: () => { setJustRaced(false); queryClient.invalidateQueries({ queryKey: ["state"] }); },
    onError: (e) => setError(e instanceof Error ? e.message : "Falha ao iniciar a corrida."),
  });
  const nextSeason = useMutation({
    mutationFn: async () => await api.nextSeason({}),
    onSuccess: () => { setJustRaced(false); queryClient.invalidateQueries({ queryKey: ["state"] }); },
    onError: (e) => setError(e instanceof Error ? e.message : "Falha ao avançar a temporada."),
  });

  const driversSorted = [...state.drivers].filter((d) => d.teamId).sort((a, b) => b.points - a.points);
  const teamsSorted = [...state.teams].sort((a, b) => b.points - a.points);
  const champ = driversSorted[0];
  const constChamp = teamsSorted[0];

  return (
    <div className="space-y-5">
      <div className="pro-shadow relative overflow-hidden rounded-2xl border border-[var(--border)]">
        <img src={heroRaceImg} alt="Carro de corrida em alta velocidade numa pista noturna iluminada, com faíscas saindo do assoalho" className="h-36 w-full object-cover sm:h-44" />
        <div className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(90deg, rgb(0 0 0 / 0.62) 0%, rgb(0 0 0 / 0.18) 55%, transparent 100%)" }} aria-hidden="true" />
        <div className="absolute inset-y-0 left-0 flex flex-col justify-center p-4">
          <p className="font-display text-sm font-semibold tracking-[0.25em]" style={{ color: "var(--accent2)" }}>TEMPORADA {state.season}</p>
          <p className="font-display mt-0.5 text-3xl font-bold uppercase leading-none text-white" style={{ textShadow: "0 2px 10px rgb(0 0 0 / 0.6)" }}>{team.name}</p>
          <p className="mt-1 text-sm text-white/85">{nextRace ? `Próxima etapa: ${nextRace.gp}` : seasonOver ? "Temporada encerrada — hora de virar o ano" : "Calendário concluído"}</p>
        </div>
      </div>
      {state.seasonReview && state.seasonReview.fromSeason === state.season - 1 && reviewClosedFor !== state.season && !state.liveRace && (
        <section className="pro-shadow overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="h-1.5 w-full" style={{ background: `linear-gradient(90deg, ${team.color}, var(--accent2), ${team.color})` }} aria-hidden="true" />
          <div className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-sm font-semibold tracking-[0.25em] text-[var(--accent2)]">VIRADA DE TEMPORADA</p>
                <h2 className="font-display mt-1 text-2xl font-bold uppercase leading-tight">O que mudou da temporada {state.seasonReview.fromSeason} para a {state.season}</h2>
              </div>
              <button
                aria-label="Fechar o resumo da virada de temporada"
                onClick={() => setReviewClosedFor(state.season)}
                className="font-display shrink-0 rounded-lg bg-[var(--surface2)] px-3 py-1.5 text-base font-bold uppercase"
              >
                Fechar
              </button>
            </div>

            {state.seasonReview.retired.length > 0 ? (
              <div className="mt-3">
                <h3 className="font-display text-lg font-bold uppercase">🏁 Aposentadorias</h3>
                <ul className="mt-1.5 space-y-2">
                  {state.seasonReview.retired.map((r) => (
                    <li key={r.code + r.name} className="rounded-xl bg-[var(--surface2)] px-3 py-2.5 text-sm">
                      <strong>{r.name}</strong> <span className="text-[var(--dim)]">({r.nationality})</span> pendurou o capacete aos <strong>{r.age} anos</strong>
                      <span className="text-[var(--dim)]"> • última equipe: {r.lastTeam} • carreira: {r.careerWins} vitória(s), {r.careerPodiums} pódio(s){r.titles ? `, ${r.titles} título(s)` : ""}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-xs text-[var(--dim)]">Quem se aposenta sai do jogo de vez — a vaga é ocupada pela nova geração que vem da base.</p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-[var(--dim)]">🏁 Nenhum piloto se aposentou nesta virada — o grid segue completo.</p>
            )}

            {state.seasonReview.graduates.length > 0 && (
              <p className="mt-3 text-sm">
                🎓 <strong>Subiram da Fórmula 2 para a F1:</strong> {state.seasonReview.graduates.join(", ")}
                <span className="text-[var(--dim)]"> — já estão no Mercado como agentes livres.</span>
              </p>
            )}
            {state.seasonReview.promotions.length > 0 && (
              <p className="mt-1.5 text-sm">
                ⬆️ <strong>Subiram da F3 para a Fórmula 2:</strong> {state.seasonReview.promotions.join(", ")}.
              </p>
            )}

            {state.seasonReview.rookies.length > 0 && (
              <div className="mt-3">
                <h3 className="font-display text-lg font-bold uppercase">🌟 Nova geração na Fórmula 3</h3>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {state.seasonReview.rookies.map((r) => (
                    <span key={r.code + r.name} className="rounded-full bg-[var(--surface2)] px-2.5 py-1 text-xs font-semibold">
                      {r.name} • {r.nationality} • {r.age} anos
                    </span>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-[var(--dim)]">Novatos com nomes fictícios e nacionalidades diferentes, criados nesta virada. Acompanhe a evolução deles na aba Categorias de base — os melhores chegam à sua equipe em alguns anos.</p>
              </div>
            )}
          </div>
        </section>
      )}
      {state.liveRace ? (
        <LiveRacePanel state={state} team={team} onFinished={() => setJustRaced(true)} />
      ) : seasonOver ? (
        <section className="pro-shadow rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="font-display text-sm font-semibold tracking-[0.25em] text-[var(--accent2)]">FIM DA TEMPORADA {state.season}</p>
          <h2 className="font-display mt-1 text-3xl font-bold uppercase leading-tight">
            {champ ? `${champ.name} é o campeão` : "Temporada encerrada"}
          </h2>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Mundial de Construtores: <strong className="text-[var(--text)]">{constChamp?.name}</strong> ({constChamp?.points} pts).
            Sua equipe terminou em <strong className="text-[var(--text)]">{teamsSorted.findIndex((t) => t.id === team.id) + 1}º</strong>.
          </p>
          {error && <p className="mt-2 text-sm text-[var(--bad)]">{error}</p>}
          <button
            aria-label="Começar a próxima temporada"
            disabled={nextSeason.isPending}
            onClick={() => nextSeason.mutate()}
            className="btn-lift font-display mt-4 w-full rounded-xl py-3 text-xl font-bold uppercase text-white disabled:opacity-50"
            style={{ background: "var(--accent)" }}
          >
            {nextSeason.isPending ? "Preparando…" : `Começar a temporada ${state.season + 1} →`}
          </button>
          <p className="mt-2 text-xs text-[var(--dim)]">Ao avançar: pilotos envelhecem e evoluem, contratos andam, carros mudam e o prêmio de construtores entra no caixa. Os veteranos podem <strong className="text-[var(--text)]">se aposentar de vez</strong>, os melhores da Fórmula 2 sobem para o mercado da F1 — e uma <strong className="text-[var(--text)]">nova geração de novatos fictícios, de vários países</strong>, entra na Fórmula 3.</p>
        </section>
      ) : nextRace && (
        <section className="pro-shadow overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="p-4 pb-0">
            <p className="font-display text-sm font-semibold tracking-[0.25em] text-[var(--accent)]">PRÓXIMA CORRIDA • ETAPA {nextRace.round} DE {state.calendar.length}</p>
            <h2 className="font-display mt-1 text-4xl font-bold uppercase leading-none">{nextRace.gp}</h2>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {nextRace.circuit} — {nextRace.country} • {nextRace.laps} voltas (nº real da corrida){nextRace.lengthKm ? ` • ${nextRace.lengthKm.toFixed(3).replace(".", ",")} km por volta` : ""} • Pista: {nextRace.type === "downforce" ? "muita pressão aerodinâmica" : nextRace.type === "highspeed" ? "alta velocidade, motor manda" : nextRace.type === "street" ? "rua, muros perto — chassi e cuidado" : "equilibrada"}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {nextRace.special && <span className="rounded-full px-2.5 py-1 text-xs font-bold" style={{ background: "var(--accent2)", color: "#14161a" }}>★ ETAPA ESPECIAL — 500 MILHAS • OVAL • PRÊMIO MAIOR</span>}
              {nextRace.sprint && <span className="rounded-full px-2.5 py-1 text-xs font-bold text-white" style={{ background: "var(--accent)" }}>⚡ FIM DE SEMANA SPRINT</span>}
              {nextRace.customId && <span className="rounded-full bg-[var(--surface2)] px-2.5 py-1 text-xs font-bold">✦ GP CRIADO POR VOCÊ</span>}
            </div>
            <p className="mt-2 text-xs text-[var(--dim)]">
              {nextRace.sprint
                ? "Formato Sprint vigente: FP1, Sprint Qualifying, corrida Sprint no sábado (pontos para os 8 primeiros: 8-7-6-5-4-3-2-1) e classificação Q1/Q2/Q3 que forma o grid do GP — a Sprint não define o grid."
                : "Formato vigente: treinos livres FP1, FP2 e FP3, classificação Q1/Q2/Q3 que forma o grid de largada e o GP no domingo (pontos para os 10 primeiros: 25-18-15-12-10-8-6-4-2-1; volta mais rápida não vale ponto desde 2025)."}
            </p>
          </div>

          {state.weatherForecast && state.weatherForecast.round === nextRace.round && (
            <div className="px-4 pt-4">
              <ForecastCard forecast={state.weatherForecast} compound={compound} onApply={setCompound} />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 p-4">
            {myDrivers.map((d) => {
              const pos = driversSorted.findIndex((x) => x.id === d.id) + 1;
              return (
                <div key={d.id} className="rounded-lg bg-[var(--surface2)] p-3">
                  <div className="flex items-baseline justify-between">
                    <span className="font-display text-xl font-bold">{d.code}</span>
                    <span className="text-xs text-[var(--dim)]">{pos > 0 ? `${pos}º no Mundial` : ""}</span>
                  </div>
                  <p className="truncate text-sm">{d.name}</p>
                  <p className="tabular mt-1 text-xs text-[var(--dim)]">{d.points} pts • {d.wins} vit • {d.podiums} pódios</p>
                  <div className="mt-2 space-y-1 text-xs">
                    <div className="flex items-center gap-2"><span className="w-14 text-[var(--dim)]">Ritmo</span><Bar value={d.pace} color={team.color} /><span className="tabular w-6 text-right">{d.pace}</span></div>
                    <div className="flex items-center gap-2"><span className="w-14 text-[var(--dim)]">Disputa</span><Bar value={d.racecraft} color={team.color} /><span className="tabular w-6 text-right">{d.racecraft}</span></div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-[var(--border)] p-4">
            <h3 className="font-display text-lg font-bold uppercase">Estratégia de box</h3>
            <p className="text-xs text-[var(--dim)]">Vale para os dois carros da sua equipe. A IA varia a dela. F2 e F3 também correm neste fim de semana.</p>

            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Pneu de largada</p>
            <div className="mt-1.5 grid grid-cols-3 gap-2" role="group" aria-label="Pneu de largada">
              {([["soft", "Macio", "rápido no seco"], ["medium", "Médio", "equilíbrio"], ["hard", "Duro", "dura a corrida"], ["intermediate", "Intermediário", "pista úmida/molhada"], ["wet", "Chuva extrema", "chuva forte, spray"]] as const).map(([id, label, hint]) => (
                <button key={id} aria-label={`Pneus ${label}`} onClick={() => setCompound(id)}
                  className="rounded-lg border px-2 py-2 text-left"
                  style={{ borderColor: compound === id ? "var(--accent2)" : "var(--border)", background: compound === id ? "var(--surface2)" : "transparent", borderWidth: compound === id ? 2 : 1 }}>
                  <span className="flex items-center gap-1.5">
                    <TireBadge compound={id} />
                    <span className="font-display text-lg font-bold leading-none">{label}</span>
                  </span>
                  <span className="mt-1 block text-[11px] text-[var(--dim)]">{hint}</span>
                </button>
              ))}
              <div className="flex items-center rounded-lg bg-[var(--surface2)] px-2.5 py-2 text-[11px] leading-snug text-[var(--dim)]">
                Na corrida ao vivo, o aviso de box chama “BOX, BOX!” uma volta antes da parada dos seus carros. Se o tempo virar, o muro também antecipa a troca de pneu.
              </div>
            </div>
            {state.weatherForecast && state.weatherForecast.round === nextRace.round && (
              state.weatherForecast.rainChance >= 50 && (compound === "soft" || compound === "medium" || compound === "hard") ? (
                <p className="mt-2 rounded-lg px-3 py-2 text-sm font-semibold" style={{ background: "color-mix(in srgb, #2979ff 16%, transparent)" }}>
                  🌧️ Atenção: {state.weatherForecast.rainChance}% de chance de chuva e você vai largar de slick. Se a pista molhar, seus carros vão sofrer até a parada para intermediários — risco de aquaplanagem e acidente.
                </p>
              ) : state.weatherForecast.rainChance <= 25 && (compound === "intermediate" || compound === "wet") ? (
                <p className="mt-2 rounded-lg px-3 py-2 text-sm font-semibold" style={{ background: "color-mix(in srgb, var(--accent2) 18%, transparent)" }}>
                  ☀️ Atenção: só {state.weatherForecast.rainChance}% de chance de chuva. Pneu de chuva em pista seca superaquece e perde segundos por volta — é uma aposta arriscada.
                </p>
              ) : null
            )}

            <div className="space-y-3 mt-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Paradas</p>
                <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-label="Número de paradas">
                  {([1, 2] as const).map((n) => (
                    <button key={n} aria-label={`${n} parada${n > 1 ? "s" : ""}`} onClick={() => setStops(n)}
                      className="font-display rounded-lg border py-2 text-lg font-bold"
                      style={{ borderColor: stops === n ? "var(--accent2)" : "var(--border)", background: stops === n ? "var(--surface2)" : "transparent", borderWidth: stops === n ? 2 : 1 }}>
                      {n} {n === 1 ? "parada" : "paradas"}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Ritmo</p>
                <div className="mt-1.5 grid grid-cols-3 gap-2" role="group" aria-label="Ritmo de corrida">
                  {([["conservative", "Leve"], ["balanced", "Normal"], ["aggressive", "Tudo!"]] as const).map(([id, label]) => (
                    <button key={id} aria-label={`Ritmo ${label}`} onClick={() => setAggression(id)}
                      className="font-display rounded-lg border py-2 text-base font-bold"
                      style={{ borderColor: aggression === id ? "var(--accent2)" : "var(--border)", background: aggression === id ? "var(--surface2)" : "transparent", borderWidth: aggression === id ? 2 : 1 }}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="mt-2 text-xs text-[var(--dim)]">Ritmo “Tudo!” ganha tempo, mas aumenta o risco de quebra e acidente — na chuva, esse risco dobra. Macio com 1 parada desgasta no fim. Com chuva no meio da prova, 2 paradas dão uma janela extra para a troca de pneus.</p>

            {error && <p className="mt-2 text-sm text-[var(--bad)]">{error}</p>}
            <button
              aria-label={`Iniciar corrida ao vivo de ${nextRace.gp}`}
              disabled={sim.isPending}
              onClick={() => sim.mutate()}
              className="btn-lift font-display mt-3 w-full rounded-xl py-4 text-2xl font-bold uppercase tracking-wide text-[var(--on-accent)] disabled:opacity-50"
              style={{ background: "linear-gradient(180deg, #f3120c, #c10500)" }}
            >
              {sim.isPending ? "Preparando a largada…" : "🏁 Iniciar corrida ao vivo"}
            </button>
            <p className="mt-2 text-xs text-[var(--dim)]">A corrida acontece ao vivo, volta a volta, com <strong className="text-[var(--text)]">chuva que molha e seca a pista, safety car, VSC e bandeiras amarela, vermelha e verde</strong> — e cronometragem real: tempos de volta de cada carro calculados pelo comprimento oficial do circuito, gaps em milésimos, ultrapassagens, aviso de box no rádio uma volta antes da parada dos seus carros, banner BOX na volta da parada, abandonos e retardatários tomando volta do líder (bandeira azul, com “+1 volta” na torre de tempos) — com pausa e controle de velocidade (0,5x a 4x — no 1x, cada volta leva cerca de 3 segundos). O resultado só entra no campeonato quando a corrida termina e você encerra a transmissão.</p>
          </div>
        </section>
      )}

      {state.lastRace && justRaced && partyClosedFor !== `${state.lastRace.season}-${state.lastRace.round}-${state.lastRace.gp}` && (
        <PodiumCelebration
          record={state.lastRace}
          playerTeamId={state.playerTeamId}
          teams={state.teams}
          onClose={() => setPartyClosedFor(`${state.lastRace!.season}-${state.lastRace!.round}-${state.lastRace!.gp}`)}
        />
      )}

      {state.lastRace && (
        <section>
          <div className="flex items-baseline justify-between">
            <h3 className="font-display text-2xl font-bold uppercase">Resultado — {state.lastRace.gp}</h3>
            {justRaced && <span className="text-xs font-semibold text-[var(--good)]">agora há pouco</span>}
          </div>
          <p className="mt-0.5 text-xs text-[var(--dim)]">{state.lastRace.strategyNote}</p>
          {state.lastRace.weather && <WeatherSummaryChips weather={state.lastRace.weather} />}
          <RaceTable record={state.lastRace} playerTeamId={state.playerTeamId} teams={state.teams} />
          <WeekendDetails record={state.lastRace} playerTeamId={state.playerTeamId} defaultOpen />
        </section>
      )}

      {(state.sponsorOffers.length > 0 || state.activeSponsors.length > 0) && (
        <button aria-label="Ver patrocínios da equipe" onClick={() => goTab("patrocinios")} className="w-full rounded-xl border p-4 text-left" style={{ borderColor: "var(--accent2)", background: "var(--surface)" }}>
          <h3 className="font-display text-lg font-bold uppercase">💰 Patrocínios</h3>
          <p className="mt-0.5 text-sm text-[var(--dim)]">
            {state.activeSponsors.length > 0
              ? <>{state.activeSponsors.length} patrocinador(es) ativo(s) rendendo <strong className="text-[var(--text)]">{money(state.activeSponsors.reduce((s, x) => s + x.annualValue, 0))}/temporada</strong>.</>
              : <>Sua equipe ainda não tem patrocinador. </>}
            {state.sponsorOffers.length > 0 && <> <strong className="text-[var(--text)]">{state.sponsorOffers.length} empresa(s)</strong> querem financiar sua equipe — veja as propostas.</>}
          </p>
        </button>
      )}

      <section className="grid grid-cols-2 gap-3">
        <button aria-label="Ver classificação completa" onClick={() => goTab("classificacao")} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left">
          <h3 className="font-display text-lg font-bold uppercase">Pilotos — top 5</h3>
          <ol className="mt-1 space-y-1 text-sm">
            {driversSorted.slice(0, 5).map((d, i) => (
              <li key={d.id} className="flex justify-between gap-2">
                <span className="truncate"><span className="tabular text-[var(--dim)]">{i + 1}.</span> {d.code} {d.teamId === team.id ? "★" : ""}</span>
                <span className="tabular font-semibold">{d.points}</span>
              </li>
            ))}
          </ol>
        </button>
        <button aria-label="Ver classificação de construtores" onClick={() => goTab("classificacao")} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left">
          <h3 className="font-display text-lg font-bold uppercase">Construtores</h3>
          <ol className="mt-1 space-y-1 text-sm">
            {teamsSorted.slice(0, 5).map((t, i) => (
              <li key={t.id} className="flex justify-between gap-2">
                <span className="truncate"><span className="tabular text-[var(--dim)]">{i + 1}.</span> {t.short} {t.id === team.id ? "★" : ""}</span>
                <span className="tabular font-semibold">{t.points}</span>
              </li>
            ))}
          </ol>
        </button>
      </section>

      {state.log.length > 0 && (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="font-display text-lg font-bold uppercase">Diário do box</h3>
          <ul className="mt-1 space-y-1.5 text-sm text-[var(--dim)]">
            {state.log.slice(0, 6).map((line, i) => <li key={i}>• {line}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

function RaceTable({ record, playerTeamId, teams }: { record: RaceRecord; playerTeamId: string; teams: Team[] }) {
  const colorOf = (id: string) => teams.find((t) => t.id === id)?.color ?? "var(--border)";
  return (
    <div className="mt-2 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      {record.results.map((r) => {
        const mine = r.teamId === playerTeamId;
        return (
          <div key={r.driverId} className="flex items-center gap-2.5 border-b border-[var(--border)] px-3 py-2 last:border-0" style={mine ? { background: "color-mix(in srgb, var(--accent) 10%, transparent)" } : undefined}>
            <PosBadge pos={r.pos} />
            <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: colorOf(r.teamId) }} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{r.driverName} {mine && <span style={{ color: "var(--accent)" }}>★ sua equipe</span>}</p>
              <p className="text-xs text-[var(--dim)]">
                {r.teamShort} • largou em {r.grid}º {r.gain > 0 ? `• ▲ ${r.gain}` : r.gain < 0 ? `• ▼ ${-r.gain}` : ""} {r.fastestLap ? "• ⚡ volta mais rápida" : ""}
              </p>
            </div>
            {r.dnf ? (
              <span className="font-display shrink-0 text-base font-bold text-[var(--bad)]">ABANDONO</span>
            ) : (
              <div className="shrink-0 text-right">
                <span className="font-display tabular block text-lg font-bold leading-none">{r.points > 0 ? `+${r.points}` : "0"} <span className="text-xs font-medium text-[var(--dim)]">pts</span></span>
                {r.pos === 1 && r.totalTime != null && <span className="tabular mt-1 block text-xs font-semibold">{fmtRaceTime(r.totalTime)}</span>}
                {r.pos > 1 && r.gap != null && (
                  <span className="tabular mt-1 block text-xs text-[var(--dim)]">
                    {record.baseLapTime && r.gap >= record.baseLapTime
                      ? `+${Math.floor(r.gap / record.baseLapTime)} volta${Math.floor(r.gap / record.baseLapTime) > 1 ? "s" : ""}`
                      : fmtGap(r.gap)}
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function WeekendDetails({ record, playerTeamId, defaultOpen, hideWeather }: { record: RaceRecord; playerTeamId: string; defaultOpen?: boolean; hideWeather?: boolean }) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  if (!record.practice && !record.qualifying && !record.sprint) return null;
  const myGrid = (record.qualifying ?? []).filter((q) => q.teamId === playerTeamId);
  return (
    <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <button aria-label="Ver treinos livres, classificação e sprint da etapa" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between p-3 text-left">
        <span className="font-display text-lg font-bold uppercase">Fim de semana completo — treinos, grid{record.sprint ? " e Sprint" : ""}</span>
        <span className="text-sm text-[var(--dim)]">{open ? "▲ fechar" : "▼ abrir"}</span>
      </button>
      {open && (
        <div className="space-y-4 border-t border-[var(--border)] p-3">
          {record.practice && (
            <div>
              <h4 className="font-display text-base font-bold uppercase">Treinos livres</h4>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
                {record.practice.map((s) => (
                  <div key={s.session} className="rounded-lg bg-[var(--surface2)] p-2.5">
                    <p className="font-display text-base font-bold">{s.session}</p>
                    <ol className="mt-1 space-y-0.5 text-xs">
                      {s.top.map((r) => <li key={r.driverId} className="tabular">{r.pos}. {r.driverCode} <span className="text-[var(--dim)]">{r.teamShort}{r.time !== undefined ? ` • ${fmtLapTime(r.time)}` : ""}</span></li>)}
                    </ol>
                    <p className="mt-1.5 border-t border-[var(--border)] pt-1 text-xs text-[var(--dim)]">Sua equipe: {s.player.map((p) => `${p.driverCode} P${p.pos}`).join(" • ")}</p>
                  </div>
                ))}
              </div>
              {record.sprintWeekend && <p className="mt-1 text-xs text-[var(--dim)]">Fim de semana Sprint: só há o FP1 — depois entram Sprint Qualifying e a Sprint.</p>}
            </div>
          )}
          {record.qualifying && (
            <div>
              <h4 className="font-display text-base font-bold uppercase">Classificação — grid de largada do GP</h4>
              <p className="text-xs text-[var(--dim)]">Q1 elimina os 10 mais lentos, Q2 elimina mais 10 e o Q3 decide a pole entre os 10 melhores (adaptação ao grid de 30 carros).{myGrid.length ? ` Seus carros largam em ${myGrid.map((q) => `P${q.pos} (${q.driverCode})`).join(" e ")}.` : ""}</p>
              <div className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-0.5 text-xs sm:grid-cols-3">
                {record.qualifying.map((q) => (
                  <p key={q.driverId} className="tabular truncate" style={q.teamId === playerTeamId ? { color: "var(--accent)", fontWeight: 700 } : undefined}>
                    {q.pos}. {q.driverCode} <span className="text-[var(--dim)]">{q.teamShort} • {q.segment}{q.time !== undefined ? ` • ${fmtLapTime(q.time)}` : ""}</span>
                  </p>
                ))}
              </div>
            </div>
          )}
          {record.sprint && (
            <div>
              <h4 className="font-display text-base font-bold uppercase">Corrida Sprint — pontos aos 8 primeiros</h4>
              <p className="text-xs text-[var(--dim)]">Grid da Sprint Qualifying (independente do grid do GP). Pontuação vigente: 8-7-6-5-4-3-2-1.</p>
              <div className="mt-1.5 space-y-0.5">
                {record.sprint.results.slice(0, 10).map((r) => (
                  <p key={r.driverId} className="tabular flex justify-between text-xs" style={r.teamId === playerTeamId ? { color: "var(--accent)", fontWeight: 700 } : undefined}>
                    <span className="truncate">{r.pos}. {r.driverName} <span className="text-[var(--dim)]">{r.teamShort}</span></span>
                    <span className="font-semibold">{r.dnf ? "abandono" : r.points > 0 ? `+${r.points} pts` : "0 pts"}</span>
                  </p>
                ))}
              </div>
            </div>
          )}
          {record.weather && !hideWeather && <WeatherSummaryChips weather={record.weather} />}
          <p className="text-xs text-[var(--dim)]">Volta mais rápida da corrida é registrada na tabela (⚡), mas, pelo regulamento vigente desde 2025, não rende ponto extra. Voltas sob bandeira amarela, VSC, safety car ou vermelha não contam para a volta mais rápida.</p>
        </div>
      )}
    </div>
  );
}

/* ------------------------------- STANDINGS ------------------------------- */

function Standings({ state }: { state: State }) {
  const [mode, setMode] = useState<"drivers" | "teams">("drivers");
  const driversSorted = [...state.drivers].filter((d) => d.teamId).sort((a, b) => b.points - a.points || b.wins - a.wins);
  const teamsSorted = [...state.teams].sort((a, b) => b.points - a.points || b.wins - a.wins);
  const teamOf = (id: string | null) => state.teams.find((t) => t.id === id);

  return (
    <div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de classificação">
        {([["drivers", "Pilotos"], ["teams", "Construtores"]] as const).map(([id, label]) => (
          <button key={id} aria-label={`Classificação de ${label}`} onClick={() => setMode(id)}
            className="font-display rounded-lg py-2.5 text-lg font-bold uppercase"
            style={{ background: mode === id ? "var(--accent)" : "var(--surface2)", color: mode === id ? "#fff" : "var(--dim)" }}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
        {mode === "drivers" ? driversSorted.map((d, i) => {
          const t = teamOf(d.teamId);
          const mine = d.teamId === state.playerTeamId;
          return (
            <div key={d.id} className="flex items-center gap-2.5 border-b border-[var(--border)] px-3 py-2.5 last:border-0" style={mine ? { background: "color-mix(in srgb, var(--accent) 10%, transparent)" } : undefined}>
              <PosBadge pos={i + 1} />
              <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: t?.color ?? "var(--border)" }} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{d.name} {mine && <span style={{ color: "var(--accent)" }}>★</span>}</p>
                <p className="text-xs text-[var(--dim)]">{t?.name} • {d.wins} vit • {d.podiums} pódios • {d.dnfs} aband.</p>
              </div>
              <span className="font-display tabular text-xl font-bold">{d.points} <span className="text-xs font-medium text-[var(--dim)]">pts</span></span>
            </div>
          );
        }) : teamsSorted.map((t, i) => {
          const mine = t.id === state.playerTeamId;
          const ds = state.drivers.filter((d) => d.teamId === t.id);
          return (
            <div key={t.id} className="flex items-center gap-2.5 border-b border-[var(--border)] px-3 py-2.5 last:border-0" style={mine ? { background: "color-mix(in srgb, var(--accent) 10%, transparent)" } : undefined}>
              <PosBadge pos={i + 1} />
              <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: t.color }} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{t.name} {mine && <span style={{ color: "var(--accent)" }}>★ sua equipe</span>}</p>
                <p className="text-xs text-[var(--dim)]">{ds.map((d) => d.code).join(" / ")} • {t.wins} vitórias • Motor {t.engineSupplier}</p>
              </div>
              <span className="font-display tabular text-xl font-bold">{t.points} <span className="text-xs font-medium text-[var(--dim)]">pts</span></span>
            </div>
          );
        })}
      </div>

      {state.champions.length > 0 && (
        <section className="pro-shadow mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="font-display text-lg font-bold uppercase">Galeria de campeões</h3>
          <ul className="mt-1 space-y-1.5 text-sm">
            {state.champions.map((c) => (
              <li key={c.season}>🏆 <strong>Temp. {c.season}:</strong> {c.driverName} ({c.teamName}) • Construtores: {c.constructorsName}</li>
            ))}
          </ul>
        </section>
      )}

      {(state.retiredGallery ?? []).length > 0 && (
        <section className="pro-shadow mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="font-display text-lg font-bold uppercase">🏁 Pilotos aposentados</h3>
          <p className="mt-0.5 text-xs text-[var(--dim)]">Quem pendurou o capacete nesta carreira — eles saíram do jogo e deram lugar à nova geração.</p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {(state.retiredGallery ?? []).map((r, i) => (
              <li key={`${r.code}-${r.age}-${i}`}>
                <strong>{r.name}</strong> <span className="text-[var(--dim)]">({r.nationality})</span>
                <span className="text-[var(--dim)]"> • aposentou aos {r.age} anos • última equipe: {r.lastTeam} • {r.careerWins} vitória(s), {r.careerPodiums} pódio(s){r.titles ? `, ${r.titles} título(s)` : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ------------------------------- TEAM & CAR ------------------------------- */

function TeamPanel({ state, team, myDrivers }: { state: State; team: Team; myDrivers: Driver[] }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const upgrade = useMutation({
    mutationFn: async (area: "aero" | "engine" | "chassis" | "reliability") => await api.upgradeCar({ area }),
    onSuccess: refresh,
    onError: (e) => setError(e instanceof Error ? e.message : "Falha no upgrade."),
  });
  const facilities = useMutation({
    mutationFn: async () => await api.upgradeFacilities({}),
    onSuccess: refresh,
    onError: (e) => setError(e instanceof Error ? e.message : "Falha na obra."),
  });
  const reset = useMutation({
    mutationFn: async () => await api.resetGame({}),
    onSuccess: refresh,
    onError: (e) => setError(e instanceof Error ? e.message : "Falha ao apagar."),
  });

  const areas: { id: "aero" | "engine" | "chassis" | "reliability"; label: string; hint: string }[] = [
    { id: "aero", label: "Aerodinâmica", hint: "Curvas de alta e pistas travadas" },
    { id: "engine", label: "Motor", hint: "Retas longas: Monza, Spa, Áustria" },
    { id: "chassis", label: "Chassi", hint: "Equilíbrio geral e pistas de rua" },
    { id: "reliability", label: "Confiabilidade", hint: "Menos quebras e abandonos" },
  ];
  const overall = Math.round((team.car.aero + team.car.engine + team.car.chassis) / 3);
  const rivals = [...state.teams].sort((a, b) => (b.car.aero + b.car.engine + b.car.chassis) - (a.car.aero + a.car.engine + a.car.chassis));
  const carRank = rivals.findIndex((t) => t.id === team.id) + 1;

  return (
    <div className="space-y-5">
      <div className="pro-shadow relative overflow-hidden rounded-2xl border border-[var(--border)]">
        <img src={pitGarageImg} alt="Garagem da equipe com o carro no cavalete e engenheiros analisando a telemetria nas telas" className="h-32 w-full object-cover sm:h-40" />
        <div className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(180deg, transparent 40%, rgb(0 0 0 / 0.55))" }} aria-hidden="true" />
        <p className="font-display absolute bottom-3 left-4 text-2xl font-bold uppercase leading-none text-white" style={{ textShadow: "0 2px 10px rgb(0 0 0 / 0.65)" }}>Garagem da {team.short}</p>
      </div>
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-2xl font-bold uppercase">Comando e fornecedores</h2>
        <p className="mt-0.5 text-xs text-[var(--dim)]">Quem manda no box e quem fornece as peças — tudo isso pesa no desempenho de cada corrida.</p>
        <div className="mt-3 space-y-3 text-sm">
          <div className="flex items-center gap-2">
            <span className="w-32 shrink-0 text-[var(--dim)]">Chefe de equipe</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{team.principalName}</span>
            <span className="w-16 shrink-0 text-right text-xs text-[var(--dim)]">Gestão {team.principalRating}</span>
            <Bar value={team.principalRating} color={team.color} />
          </div>
          <div className="flex items-center gap-2">
            <span className="w-32 shrink-0 text-[var(--dim)]">Engenheiro-chefe</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{team.engineerName}</span>
            <span className="w-16 shrink-0 text-right text-xs text-[var(--dim)]">Eng. {team.engineerRating}</span>
            <Bar value={team.engineerRating} color={team.color} />
          </div>
          <div className="flex items-center gap-2">
            <span className="w-32 shrink-0 text-[var(--dim)]">Fabricante</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{team.engineSupplier}</span>
            <span className="w-16 shrink-0 text-right text-xs text-[var(--dim)]">Motor {team.car.engine}</span>
            <Bar value={team.car.engine} color={team.color} />
          </div>
          <div className="flex items-center gap-2">
            <span className="w-32 shrink-0 text-[var(--dim)]">Pneus</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{team.tireBrand}</span>
            <span className="w-16 shrink-0 text-right text-xs text-[var(--dim)]">Ader. {team.tireGrip}</span>
            <Bar value={team.tireGrip} color="var(--accent2)" />
          </div>
          <p className="text-xs text-[var(--dim)]">Durabilidade dos pneus: <strong className="text-[var(--text)]">{team.tireDurability}</strong> — borracha mais dura desgasta menos e quebra menos; mais aderente faz volta rápida, mas cobra no fim da corrida.</p>
        </div>
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-2xl font-bold uppercase">O carro</h2>
          <span className="text-sm text-[var(--dim)]">Desempenho geral <strong className="tabular text-[var(--text)]">{overall}</strong> • {carRank}º do grid</span>
        </div>
        <p className="mt-0.5 text-xs text-[var(--dim)]">Cada upgrade soma +2 no atributo. O preço sobe conforme o nível — e a IA também desenvolve entre temporadas.</p>
        {error && <p className="mt-2 text-sm text-[var(--bad)]">{error}</p>}
        <div className="mt-3 space-y-3">
          {areas.map((a) => {
            const v = team.car[a.id];
            const cost = upgradeCost(v);
            const afford = team.budget >= cost && v < 99;
            return (
              <div key={a.id} className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-semibold">{a.label} <span className="tabular font-display text-lg font-bold">{v}</span></span>
                    <span className="text-xs text-[var(--dim)]">{a.hint}</span>
                  </div>
                  <Bar value={v} color={team.color} />
                </div>
                <button
                  aria-label={`Melhorar ${a.label} por ${money(cost)}`}
                  disabled={!afford || upgrade.isPending}
                  onClick={() => upgrade.mutate(a.id)}
                  className="font-display shrink-0 rounded-lg px-3 py-2 text-base font-bold text-white disabled:opacity-40"
                  style={{ background: "var(--accent)" }}
                >
                  +2 • {money(cost)}
                </button>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex items-center gap-3 border-t border-[var(--border)] pt-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold">Instalações <span className="tabular font-display text-lg font-bold">{team.facilities}</span></span>
              <span className="text-xs text-[var(--dim)]">Fábrica melhor = operação mais eficiente</span>
            </div>
            <Bar value={team.facilities} color="var(--accent2)" />
          </div>
          <button
            aria-label={`Melhorar instalações por ${money(facilitiesCost(team.facilities))}`}
            disabled={team.budget < facilitiesCost(team.facilities) || team.facilities >= 99 || facilities.isPending}
            onClick={() => facilities.mutate()}
            className="font-display shrink-0 rounded-lg px-3 py-2 text-base font-bold disabled:opacity-40"
            style={{ background: "var(--surface2)", color: "var(--text)" }}
          >
            +2 • {money(facilitiesCost(team.facilities))}
          </button>
        </div>
        <p className="mt-2 text-xs text-[var(--dim)]">Caixa atual: <strong className="text-[var(--text)]">{money(team.budget)}</strong>. Cuidado: cada GP cobra custos operacionais e os salários pesam nas contratações.</p>
      </section>

      <section>
        <h2 className="font-display text-2xl font-bold uppercase">Seus pilotos</h2>
        <div className="mt-2 space-y-3">
          {myDrivers.map((d) => (
            <div key={d.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-2xl font-bold leading-none">{d.name} <span className="text-base text-[var(--dim)]">{d.code}</span></h3>
                <span className="text-xs text-[var(--dim)]">{d.age} anos • {d.nationality}</span>
              </div>
              <p className="tabular mt-1 text-sm text-[var(--dim)]">{d.points} pts • {d.wins} vitórias • {d.podiums} pódios • salário {money(d.salary)}/ano • contrato: {d.contractYears} ano(s)</p>
              <p className="tabular mt-0.5 text-xs text-[var(--dim)]">Carreira toda: {d.careerWins ?? 0} vitória(s) • {d.careerPodiums ?? 0} pódio(s) • {d.titles ?? 0} título(s) mundial(is)</p>
              <div className="mt-2 space-y-1.5 text-xs">
                {([["Ritmo", d.pace], ["Disputa", d.racecraft], ["Regularidade", d.consistency]] as const).map(([label, v]) => (
                  <div key={label} className="flex items-center gap-2">
                    <span className="w-24 text-[var(--dim)]">{label}</span>
                    <Bar value={v} color={team.color} />
                    <span className="tabular w-6 text-right font-semibold">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-[var(--dim)]">Quer trocar um piloto? Vá à aba Mercado — dá para contratar livres (incluindo os formados da Fórmula 2) ou tirar pilotos de outras equipes pagando a multa.</p>
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-2xl font-bold uppercase">Finanças recentes</h2>
        {state.finances.length <= 1 ? (
          <p className="mt-1 text-sm text-[var(--dim)]">Nenhum movimento ainda além do orçamento inicial.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {state.finances.slice(0, 12).map((f, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-[var(--dim)]">T{f.season} • {f.label}</span>
                <span className="tabular shrink-0 font-semibold" style={{ color: f.amount >= 0 ? "var(--good)" : "var(--bad)" }}>
                  {f.amount >= 0 ? "+" : "−"}{money(Math.abs(f.amount))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-[var(--bad)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-xl font-bold uppercase text-[var(--bad)]">Encerrar carreira</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">Apaga esta carreira salva para começar outra com outra equipe. Não tem volta.</p>
        {!confirmReset ? (
          <button aria-label="Apagar carreira atual" onClick={() => setConfirmReset(true)} className="font-display mt-3 rounded-lg px-4 py-2 text-lg font-bold text-white" style={{ background: "var(--bad)" }}>
            Apagar carreira
          </button>
        ) : (
          <div className="mt-3 flex gap-2">
            <button aria-label="Confirmar apagar carreira" disabled={reset.isPending} onClick={() => reset.mutate()} className="font-display rounded-lg px-4 py-2 text-lg font-bold text-white disabled:opacity-50" style={{ background: "var(--bad)" }}>
              Sim, apagar tudo
            </button>
            <button aria-label="Cancelar apagar carreira" onClick={() => setConfirmReset(false)} className="font-display rounded-lg px-4 py-2 text-lg font-bold" style={{ background: "var(--surface2)" }}>
              Cancelar
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

/* ------------------------------- PATROCÍNIOS ------------------------------- */

const TIER_LABEL: Record<string, string> = { title: "Master", major: "Grande", minor: "Apoiador" };

function SponsorsPanel({ state, team }: { state: State; team: Team }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmEnd, setConfirmEnd] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : "Algo deu errado.");
  const accept = useMutation({ mutationFn: async (offerId: string) => await api.acceptSponsor({ offerId }), onSuccess: () => { setNotice("Patrocínio assinado! O bônus já entrou no caixa e a marca já está no carro (aba Pintura)."); setError(""); refresh(); }, onError: fail });
  const dismiss = useMutation({ mutationFn: async (offerId: string) => await api.dismissSponsorOffer({ offerId }), onSuccess: () => { setNotice("Proposta recusada."); setError(""); refresh(); }, onError: fail });
  const terminate = useMutation({ mutationFn: async (sponsorId: string) => await api.terminateSponsor({ sponsorId }), onSuccess: () => { setConfirmEnd(null); setNotice("Contrato encerrado."); setError(""); refresh(); }, onError: fail });
  const seek = useMutation({ mutationFn: async () => await api.seekSponsors({}), onSuccess: () => { setNotice("Nova proposta recebida!"); setError(""); refresh(); }, onError: fail });

  const annualTotal = state.activeSponsors.reduce((s, x) => s + x.annualValue, 0);
  const perRace = state.calendar.length ? annualTotal / state.calendar.length : 0;
  const titleTaken = state.activeSponsors.some((s) => s.tier === "title");

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-2xl font-bold uppercase">Quem financia a {team.name}</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Empresas procuram sua equipe com propostas de patrocínio. Ao assinar, você recebe um <strong className="text-[var(--text)]">bônus imediato</strong> e o <strong className="text-[var(--text)]">valor anual pago em parcelas a cada GP</strong> (com bônus por vitória e pódio).
          Em troca, a maioria cobra uma <strong className="text-[var(--text)]">meta de posição nos Construtores</strong>: se a equipe terminar abaixo dela, o patrocinador sai no fim da temporada.
          Máximo de <strong className="text-[var(--text)]">4 patrocinadores</strong>, sendo só <strong className="text-[var(--text)]">1 master</strong>.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-[var(--surface2)] p-2.5"><div className="font-display tabular text-xl font-bold">{state.activeSponsors.length}/4</div><div className="text-xs text-[var(--dim)]">ativos</div></div>
          <div className="rounded-lg bg-[var(--surface2)] p-2.5"><div className="font-display tabular text-xl font-bold" style={{ color: "var(--good)" }}>{money(annualTotal)}</div><div className="text-xs text-[var(--dim)]">por temporada</div></div>
          <div className="rounded-lg bg-[var(--surface2)] p-2.5"><div className="font-display tabular text-xl font-bold">{money(perRace)}</div><div className="text-xs text-[var(--dim)]">por GP</div></div>
        </div>
        {error && <p className="mt-2 text-sm text-[var(--bad)]">{error}</p>}
        {notice && <p className="mt-2 text-sm text-[var(--good)]">{notice}</p>}
      </section>

      <section>
        <h2 className="font-display text-2xl font-bold uppercase">Patrocinadores atuais</h2>
        {state.activeSponsors.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--dim)]">Nenhum patrocinador ainda. Aceite uma proposta abaixo para começar a receber por GP — e coloque a marca no carro na aba Pintura do carro.</p>
        ) : (
          <div className="mt-2 space-y-2.5">
            {state.activeSponsors.map((s) => {
              const penalty = Math.round(s.annualValue * 0.25 * 10) / 10;
              const placement = state.sponsorPlacements[s.id];
              return (
                <div key={s.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                  <div className="flex items-start gap-3">
                    <span className="mt-1 h-10 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-xl font-bold uppercase leading-none">{s.company} <span className="ml-1 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-[11px] font-bold align-middle">{TIER_LABEL[s.tier]}</span></p>
                      <p className="mt-1 text-xs text-[var(--dim)]">{s.sector} • assinado na temp. {s.signedSeason} • restam {s.seasonsRemaining} temporada(s) • já rendeu {money(s.totalEarned)}</p>
                      <p className="tabular mt-1 text-sm"><strong>{money(s.annualValue)}/temporada</strong> <span className="text-[var(--dim)]">({money(s.annualValue / Math.max(1, state.calendar.length))} por GP)</span></p>
                      <p className="mt-0.5 text-xs" style={{ color: s.minPosition ? "var(--accent2)" : "var(--dim)" }}>{s.minPosition ? `Meta: terminar os Construtores em P${s.minPosition} ou melhor` : "Sem meta de resultado"}</p>
                      <p className="mt-0.5 text-xs text-[var(--dim)]">{placement && placement !== "none" ? "Está no carro — veja na aba Pintura do carro." : "Ainda não aparece no carro — posicione na aba Pintura do carro."}</p>
                    </div>
                  </div>
                  {confirmEnd === s.id ? (
                    <div className="mt-2.5 flex gap-2">
                      <button aria-label={`Confirmar encerramento com ${s.company}`} disabled={terminate.isPending} onClick={() => terminate.mutate(s.id)} className="font-display flex-1 rounded-lg py-2 text-base font-bold text-white disabled:opacity-50" style={{ background: "var(--bad)" }}>Encerrar pagando {money(penalty)} de multa</button>
                      <button aria-label="Cancelar encerramento" onClick={() => setConfirmEnd(null)} className="font-display rounded-lg px-4 py-2 text-base font-bold" style={{ background: "var(--surface2)" }}>Voltar</button>
                    </div>
                  ) : (
                    <button aria-label={`Encerrar contrato com ${s.company}`} onClick={() => setConfirmEnd(s.id)} className="font-display mt-2.5 w-full rounded-lg py-2 text-base font-bold" style={{ background: "var(--surface2)" }}>Encerrar contrato (multa de {money(penalty)})</button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-bold uppercase">Querem financiar sua equipe</h2>
          <button aria-label="Buscar novos patrocinadores por US$ 0,8 mi" disabled={seek.isPending} onClick={() => seek.mutate()} className="font-display shrink-0 rounded-lg px-3 py-1.5 text-sm font-bold disabled:opacity-40" style={{ background: "var(--surface2)" }}>Buscar mais ({money(0.8)})</button>
        </div>
        {state.sponsorOffers.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--dim)]">Nenhuma proposta na mesa agora. Use “Buscar mais” ou avance a temporada: bons resultados atraem empresas maiores.</p>
        ) : (
          <div className="mt-2 space-y-2.5">
            {state.sponsorOffers.map((o) => {
              const blocked = state.activeSponsors.length >= 4 ? "Equipe já tem 4 patrocinadores" : o.tier === "title" && titleTaken ? "Você já tem um patrocinador master" : null;
              return (
                <div key={o.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                  <div className="flex items-start gap-3">
                    <span className="mt-1 h-10 w-2.5 shrink-0 rounded-full" style={{ background: o.color }} />
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-xl font-bold uppercase leading-none">{o.company} <span className="ml-1 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-[11px] font-bold align-middle">{TIER_LABEL[o.tier]}</span></p>
                      <p className="mt-1 text-xs text-[var(--dim)]">{o.sector}</p>
                      <p className="mt-1 text-sm">{o.description}</p>
                      <div className="tabular mt-2 grid grid-cols-2 gap-1.5 text-xs sm:grid-cols-4">
                        <span className="rounded-md bg-[var(--surface2)] px-2 py-1.5"><strong className="block text-sm">{money(o.annualValue)}</strong>por temporada</span>
                        <span className="rounded-md bg-[var(--surface2)] px-2 py-1.5"><strong className="block text-sm">{money(o.signingBonus)}</strong>bônus ao assinar</span>
                        <span className="rounded-md bg-[var(--surface2)] px-2 py-1.5"><strong className="block text-sm">{o.durationSeasons} temporada(s)</strong>duração</span>
                        <span className="rounded-md bg-[var(--surface2)] px-2 py-1.5"><strong className="block text-sm">{o.minPosition ? `P${o.minPosition} ou melhor` : "—"}</strong>meta Construtores</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <button aria-label={`Assinar patrocínio com ${o.company}`} disabled={!!blocked || accept.isPending} onClick={() => accept.mutate(o.id)} className="font-display flex-1 rounded-lg py-2.5 text-base font-bold text-white disabled:opacity-40" style={{ background: "var(--accent)" }}>{blocked ?? "Assinar patrocínio"}</button>
                    <button aria-label={`Recusar proposta de ${o.company}`} disabled={dismiss.isPending} onClick={() => dismiss.mutate(o.id)} className="font-display rounded-lg px-4 py-2.5 text-base font-bold disabled:opacity-40" style={{ background: "var(--surface2)" }}>Recusar</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

/* ------------------------------- PINTURA DO CARRO ------------------------------- */

const PLACEMENT_LABEL: Record<string, string> = {
  sidepod: "Lateral do carro (sidepod)", enginecover: "Tampa do motor", rearwing: "Asa traseira",
  nose: "Bico", halo: "Halo", frontwing: "Asa dianteira", none: "Não exibir no carro",
};
const LIVERY_SWATCHES = ["#E10600", "#E8002D", "#FF8000", "#FFD60A", "#00A651", "#229971", "#0093CC", "#3671C6", "#7B2CBF", "#27F4D2", "#14161A", "#1E222A", "#F2F3F5", "#B6BABD"];

function CarDrawing({ state, team }: { state: State; team: Team }) {
  const { primary, secondary, accent } = state.livery;
  const byPlacement = new Map<string, (typeof state.activeSponsors)[number]>();
  for (const s of state.activeSponsors) {
    const p = state.sponsorPlacements[s.id];
    if (p && p !== "none") byPlacement.set(p, s);
  }
  const brand = (p: string) => byPlacement.get(p)?.company ?? "";
  const brandColor = (p: string) => byPlacement.get(p)?.color ?? accent;
  const short = (name: string, n: number) => (name.length > n ? name.slice(0, n) : name);
  const tireLabel = short(team.tireBrand.split(" ")[0] ?? "", 9);
  return (
    <svg viewBox="0 0 360 668" className="mx-auto w-full max-w-[340px]" role="img" aria-label={`Desenho do carro da ${team.name} visto de cima, com a pintura atual, os patrocínios posicionados, motor ${team.engineSupplier} e pneus ${team.tireBrand}`}>
      <rect x="0" y="0" width="360" height="668" rx="12" fill="var(--surface2)" />
      {/* assoalho / sombra do carro */}
      <path d="M180 84 C140 92 128 150 130 230 C131 280 138 310 128 350 C120 384 128 420 146 448 C160 472 170 520 174 596 L186 596 C190 520 200 472 214 448 C232 420 240 384 232 350 C222 310 229 280 230 230 C232 150 220 92 180 84 Z" fill="#000" opacity="0.25" />
      {/* asa traseira (no topo) */}
      <rect x="66" y="26" width="8" height="58" rx="2" fill={secondary} />
      <rect x="286" y="26" width="8" height="58" rx="2" fill={secondary} />
      <rect x="70" y="34" width="220" height="26" rx="4" fill={secondary} />
      <rect x="80" y="64" width="200" height="12" rx="3" fill={secondary} opacity="0.8" />
      <text x="180" y="52" textAnchor="middle" fontSize="13" fontWeight="800" fill={brand("rearwing") ? brandColor("rearwing") : accent}>{short(brand("rearwing") || team.short, 16)}</text>
      {/* pneus traseiros */}
      {[30, 284].map((x) => (
        <g key={x}>
          <rect x={x} y="102" width="46" height="94" rx="14" fill="#101216" stroke="#000" strokeWidth="2" />
          <text x={x + 23} y="149" textAnchor="middle" fontSize="8" fontWeight="700" fill="#F2F3F5" transform={`rotate(-90 ${x + 23} 149)`}>{tireLabel}</text>
        </g>
      ))}
      {/* braços da suspensão traseira */}
      <line x1="76" y1="118" x2="150" y2="140" stroke="#101216" strokeWidth="5" />
      <line x1="284" y1="118" x2="210" y2="140" stroke="#101216" strokeWidth="5" />
      <line x1="76" y1="180" x2="148" y2="168" stroke="#101216" strokeWidth="5" />
      <line x1="284" y1="180" x2="212" y2="168" stroke="#101216" strokeWidth="5" />
      {/* corpo central visto de cima */}
      <path d="M150 108 C140 190 138 250 144 306 C148 348 156 396 164 442 C170 486 175 540 177 592 L183 592 C185 540 190 486 196 442 C204 396 212 348 216 306 C222 250 220 190 210 108 C196 98 164 98 150 108 Z" fill={primary} stroke={secondary} strokeWidth="2" />
      {/* tampa do motor / barbatana */}
      <path d="M168 104 L192 104 L198 268 L188 292 L172 292 L162 268 Z" fill={primary} stroke={secondary} strokeWidth="1.5" />
      <text x="180" y="198" textAnchor="middle" fontSize="12" fontWeight="700" fill={brand("enginecover") ? brandColor("enginecover") : accent} transform="rotate(-90 180 198)">{short(brand("enginecover") || team.engineSupplier, 18)}</text>
      {/* tomada de ar do motor, atrás do cockpit */}
      <path d="M167 306 L171 282 L189 282 L193 306 Z" fill={secondary} />
      {/* sidepods com o patrocinador principal, um de cada lado */}
      <path d="M144 302 C116 312 106 350 114 388 C120 414 136 424 150 416 C142 380 140 340 144 302 Z" fill={secondary} opacity="0.95" />
      <path d="M216 302 C244 312 254 350 246 388 C240 414 224 424 210 416 C218 380 220 340 216 302 Z" fill={secondary} opacity="0.95" />
      <text x="128" y="359" textAnchor="middle" fontSize="12" fontWeight="800" fill={brand("sidepod") ? brandColor("sidepod") : accent} transform="rotate(-90 128 359)">{short(brand("sidepod") || team.name, 16)}</text>
      <text x="232" y="359" textAnchor="middle" fontSize="12" fontWeight="800" fill={brand("sidepod") ? brandColor("sidepod") : accent} transform="rotate(90 232 359)">{short(brand("sidepod") || team.name, 16)}</text>
      {/* cockpit no meio, com halo em volta */}
      <ellipse cx="180" cy="352" rx="25" ry="44" fill="#101216" />
      <path d="M156 330 C160 364 168 380 180 386 C192 380 200 364 204 330" fill="none" stroke={secondary} strokeWidth="7" strokeLinecap="round" />
      <line x1="180" y1="386" x2="180" y2="400" stroke={secondary} strokeWidth="6" />
      {/* capacete do piloto */}
      <circle cx="180" cy="352" r="13" fill={accent} stroke={secondary} strokeWidth="2" />
      <text x="180" y="418" textAnchor="middle" fontSize="9" fontWeight="700" fill={brand("halo") ? brandColor("halo") : accent}>{short(brand("halo"), 12)}</text>
      {/* espelhos */}
      <rect x="138" y="316" width="12" height="7" rx="2" fill={secondary} />
      <rect x="210" y="316" width="12" height="7" rx="2" fill={secondary} />
      {/* bico longo até a asa dianteira */}
      <rect x="176" y="428" width="8" height="42" fill={accent} opacity="0.85" />
      <text x="180" y="490" textAnchor="middle" fontSize="12" fontWeight="700" fill={accent}>{team.short}</text>
      <text x="180" y="542" textAnchor="middle" fontSize="10" fontWeight="700" fill={brand("nose") ? brandColor("nose") : accent} transform="rotate(-90 180 542)">{short(brand("nose"), 12)}</text>
      {/* braços da suspensão dianteira */}
      <line x1="78" y1="470" x2="164" y2="486" stroke="#101216" strokeWidth="5" />
      <line x1="282" y1="470" x2="196" y2="486" stroke="#101216" strokeWidth="5" />
      <line x1="78" y1="528" x2="166" y2="520" stroke="#101216" strokeWidth="5" />
      <line x1="282" y1="528" x2="194" y2="520" stroke="#101216" strokeWidth="5" />
      {/* pneus dianteiros */}
      {[32, 282].map((x) => (
        <g key={x}>
          <rect x={x} y="452" width="44" height="88" rx="13" fill="#101216" stroke="#000" strokeWidth="2" />
          <text x={x + 22} y="496" textAnchor="middle" fontSize="8" fontWeight="700" fill="#F2F3F5" transform={`rotate(-90 ${x + 22} 496)`}>{tireLabel}</text>
        </g>
      ))}
      {/* asa dianteira (embaixo) */}
      <rect x="58" y="578" width="8" height="48" rx="2" fill={secondary} />
      <rect x="294" y="578" width="8" height="48" rx="2" fill={secondary} />
      <rect x="76" y="582" width="208" height="13" rx="3" fill={secondary} opacity="0.85" />
      <rect x="64" y="599" width="232" height="22" rx="4" fill={secondary} />
      <text x="180" y="614" textAnchor="middle" fontSize="10" fontWeight="700" fill={brand("frontwing") ? brandColor("frontwing") : accent}>{short(brand("frontwing"), 14)}</text>
      <text x="180" y="650" textAnchor="middle" fontSize="12" fill="var(--dim)">Motor {team.engineSupplier} • Pneus {team.tireBrand} (aderência {team.tireGrip} • durabilidade {team.tireDurability})</text>
    </svg>
  );
}

function LiveryPanel({ state, team }: { state: State; team: Team }) {
  const queryClient = useQueryClient();
  const catalogQ = useQuery({ queryKey: ["catalog"], queryFn: () => api.getCatalog({}) });
  const [primary, setPrimary] = useState(state.livery.primary);
  const [secondary, setSecondary] = useState(state.livery.secondary);
  const [accent, setAccent] = useState(state.livery.accent);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : "Algo deu errado.");
  const saveLivery = useMutation({
    mutationFn: async () => await api.updateLivery({ primary, secondary, accent }),
    onSuccess: () => { setNotice("Pintura salva!"); setError(""); refresh(); },
    onError: fail,
  });
  const placement = useMutation({
    mutationFn: async (args: { sponsorId: string; placement: "sidepod" | "nose" | "rearwing" | "halo" | "frontwing" | "enginecover" | "none" }) => await api.setSponsorPlacement({ ...args }),
    onSuccess: () => { setError(""); refresh(); },
    onError: fail,
  });
  const engine = useMutation({
    mutationFn: async (engineSupplierId: string) => await api.changeEngineSupplier({ engineSupplierId }),
    onSuccess: () => { setNotice("Motor trocado! A nova potência já vale no carro."); setError(""); refresh(); },
    onError: fail,
  });
  const tires = useMutation({
    mutationFn: async (tireBrandId: string) => await api.changeTireBrand({ tireBrandId }),
    onSuccess: () => { setNotice("Pneus trocados!"); setError(""); refresh(); },
    onError: fail,
  });
  const creation = (catalogQ.data?.catalog as Catalog | undefined)?.creation as Creation | undefined;
  const dirty = primary !== state.livery.primary || secondary !== state.livery.secondary || accent !== state.livery.accent;
  const previewState = { ...state, livery: { primary, secondary, accent } };

  const colorRow = (label: string, value: string, setter: (v: string) => void) => (
    <div>
      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">{label}</span>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {LIVERY_SWATCHES.map((c) => (
          <button key={c} aria-label={`${label}: cor ${c}`} onClick={() => setter(c)} className="h-8 w-8 rounded-lg border-2" style={{ background: c, borderColor: value === c ? "var(--text)" : "var(--border)" }} />
        ))}
        <input type="color" aria-label={`${label}: escolher qualquer cor`} value={value} onChange={(e) => setter(e.target.value)} className="h-8 w-12 cursor-pointer rounded-lg border border-[var(--border)] bg-transparent" />
        <span className="tabular text-xs text-[var(--dim)]">{value.toUpperCase()}</span>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-2xl font-bold uppercase">O carro da {team.name}</h2>
        <p className="mt-0.5 text-xs text-[var(--dim)]">O carro visto de cima — asa traseira no topo, cockpit no meio e asa dianteira embaixo — com a pintura, os patrocínios posicionados, a fabricante de motor e a marca de pneus. Tudo que você mudar aqui aparece no desenho na hora.</p>
        <div className="mt-3"><CarDrawing state={previewState} team={team} /></div>
        {error && <p className="mt-2 text-sm text-[var(--bad)]">{error}</p>}
        {notice && <p className="mt-2 text-sm text-[var(--good)]">{notice}</p>}
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-xl font-bold uppercase">Pintura (livery)</h2>
        <div className="mt-3 space-y-3">
          {colorRow("Cor principal", primary, setPrimary)}
          {colorRow("Cor secundária", secondary, setSecondary)}
          {colorRow("Cor de destaque", accent, setAccent)}
        </div>
        <button aria-label="Salvar pintura do carro" disabled={!dirty || saveLivery.isPending} onClick={() => saveLivery.mutate()} className="font-display mt-4 w-full rounded-xl py-3 text-lg font-bold uppercase text-white disabled:opacity-40" style={{ background: "var(--accent)" }}>
          {saveLivery.isPending ? "Aplicando…" : dirty ? "Salvar pintura" : "Pintura atual já salva"}
        </button>
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-xl font-bold uppercase">Patrocínios no carro</h2>
        {state.activeSponsors.length === 0 ? (
          <p className="mt-1 text-sm text-[var(--dim)]">Nenhum patrocinador ativo. Assine contratos na aba Patrocínios e as marcas aparecem aqui para você posicionar no carro.</p>
        ) : (
          <div className="mt-2 space-y-2.5">
            {state.activeSponsors.map((s) => (
              <div key={s.id} className="flex items-center gap-3">
                <span className="h-8 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{s.company}</span>
                <select aria-label={`Onde exibir ${s.company} no carro`} value={state.sponsorPlacements[s.id] ?? "none"} disabled={placement.isPending}
                  onChange={(e) => placement.mutate({ sponsorId: s.id, placement: e.target.value as "sidepod" | "nose" | "rearwing" | "halo" | "frontwing" | "enginecover" | "none" })}
                  className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-2 text-sm">
                  {Object.entries(PLACEMENT_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </div>
            ))}
            <p className="text-xs text-[var(--dim)]">Cada espaço do carro mostra uma marca por vez: se escolher um espaço ocupado, a marca anterior sai do carro (o contrato continua valendo).</p>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-xl font-bold uppercase">Motor aplicado</h2>
        <p className="mt-0.5 text-xs text-[var(--dim)]">Atual: <strong className="text-[var(--text)]">{team.engineSupplier}</strong> — atributo Motor do carro em <strong className="text-[var(--text)]">{team.car.engine}</strong>. Trocar assina um novo contrato anual pelo valor da fabricante.</p>
        <div className="mt-2 space-y-2">
          {(creation?.engineSuppliers ?? []).map((e) => (
            <div key={e.id} className="flex items-center gap-3 rounded-lg border border-[var(--border)] px-3 py-2.5" style={team.engineSupplier === e.name ? { borderColor: "var(--accent2)", borderWidth: 2 } : undefined}>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{e.name}</span><span className="text-xs text-[var(--dim)]">Potência {e.power}</span></span>
              {team.engineSupplier === e.name
                ? <span className="font-display text-base font-bold" style={{ color: "var(--good)" }}>no carro</span>
                : <button aria-label={`Trocar motor para ${e.name} por ${money(e.fee)}`} disabled={engine.isPending || team.budget < e.fee} onClick={() => engine.mutate(e.id)} className="font-display shrink-0 rounded-lg px-3 py-1.5 text-base font-bold text-white disabled:opacity-40" style={{ background: "var(--accent)" }}>{money(e.fee)}</button>}
            </div>
          ))}
          {!creation && <p className="text-sm text-[var(--dim)]">Carregando fabricantes…</p>}
        </div>
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-xl font-bold uppercase">Pneus aplicados</h2>
        <p className="mt-0.5 text-xs text-[var(--dim)]">Atual: <strong className="text-[var(--text)]">{team.tireBrand}</strong> — aderência {team.tireGrip}, durabilidade {team.tireDurability}. Troca por {money(1.5)}.</p>
        <div className="mt-2 space-y-2">
          {(creation?.tireBrands ?? []).map((t) => (
            <div key={t.id} className="flex items-center gap-3 rounded-lg border border-[var(--border)] px-3 py-2.5" style={team.tireBrand === t.name ? { borderColor: "var(--accent2)", borderWidth: 2 } : undefined}>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{t.name}</span><span className="text-xs text-[var(--dim)]">Aderência {t.grip} • Durabilidade {t.durability}</span></span>
              {team.tireBrand === t.name
                ? <span className="font-display text-base font-bold" style={{ color: "var(--good)" }}>no carro</span>
                : <button aria-label={`Trocar pneus para ${t.name} por ${money(1.5)}`} disabled={tires.isPending || team.budget < 1.5} onClick={() => tires.mutate(t.id)} className="font-display shrink-0 rounded-lg px-3 py-1.5 text-base font-bold text-white disabled:opacity-40" style={{ background: "var(--accent)" }}>{money(1.5)}</button>}
            </div>
          ))}
          {!creation && <p className="text-sm text-[var(--dim)]">Carregando marcas de pneus…</p>}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------- MARKET ------------------------------- */

function Market({ state, team, myDrivers }: { state: State; team: Team; myDrivers: Driver[] }) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const hire = useMutation({
    mutationFn: async (args: { driverId: string; replaceDriverId: string }) => await api.hireDriver({ ...args }),
    onSuccess: () => { setSelected(null); setNotice("Contratação fechada! O novo piloto já aparece na sua equipe."); queryClient.invalidateQueries({ queryKey: ["state"] }); },
    onError: (e) => setError(e instanceof Error ? e.message : "Falha na contratação."),
  });

  const candidates = state.drivers
    .filter((d) => d.teamId !== team.id)
    .sort((a, b) => b.pace - a.pace);
  const teamName = (id: string | null) => (id ? state.teams.find((t) => t.id === id)?.name ?? "" : "Sem equipe");
  const costOf = (d: Driver) => Math.round((d.salary + (d.teamId ? Math.round(d.salary * 1.2 * 10) / 10 : 0)) * 10) / 10;
  const sel = candidates.find((d) => d.id === selected) ?? null;

  return (
    <div>
      <p className="text-sm text-[var(--dim)]">
        Contratar custa o <strong className="text-[var(--text)]">1º ano de salário</strong> — e, se o piloto tiver equipe, uma <strong className="text-[var(--text)]">multa de 120% do salário</strong>.
        Quem sai assume a vaga deixada (troca direta) ou fica livre. Caixa: <strong className="text-[var(--text)]">{money(team.budget)}</strong>.
      </p>
      {error && <p className="mt-2 text-sm text-[var(--bad)]">{error}</p>}
      {notice && <p className="mt-2 text-sm text-[var(--good)]">{notice}</p>}

      {sel && (
        <div className="sticky top-[104px] z-10 mt-3 rounded-xl border-2 p-4" style={{ borderColor: "var(--accent2)", background: "var(--surface)" }}>
          <h3 className="font-display text-xl font-bold uppercase">Contratar {sel.name}?</h3>
          <p className="text-sm text-[var(--dim)]">Custo total agora: <strong className="text-[var(--text)]">{money(costOf(sel))}</strong>. Escolha quem ele substitui:</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {myDrivers.map((mine) => (
              <button key={mine.id} aria-label={`Contratar ${sel.name} no lugar de ${mine.name}`} disabled={hire.isPending}
                onClick={() => hire.mutate({ driverId: sel.id, replaceDriverId: mine.id })}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-white disabled:opacity-50" style={{ background: "var(--accent)" }}>
                No lugar de {mine.name} <span className="block text-xs font-normal opacity-80">ritmo {mine.pace} • {mine.points} pts</span>
              </button>
            ))}
          </div>
          <button aria-label="Cancelar contratação" onClick={() => setSelected(null)} className="mt-2 w-full rounded-lg py-2 text-sm font-semibold" style={{ background: "var(--surface2)" }}>
            Cancelar
          </button>
        </div>
      )}

      <div className="mt-3 space-y-2.5">
        {candidates.map((d) => {
          const cost = costOf(d);
          const afford = team.budget >= cost;
          return (
            <div key={d.id} className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{d.name} <span className="text-[var(--dim)]">{d.code}</span></p>
                <p className="text-xs text-[var(--dim)]">{teamName(d.teamId)} • {d.age} anos • {d.nationality}</p>
                <p className="tabular mt-0.5 text-xs">
                  Ritmo <strong>{d.pace}</strong> • Disputa <strong>{d.racecraft}</strong> • Regular. <strong>{d.consistency}</strong>
                  {d.teamId ? <> • <strong>{d.points} pts</strong> na temporada</> : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-display tabular text-lg font-bold leading-none">{money(cost)}</div>
                <button
                  aria-label={`Selecionar ${d.name} para contratar`}
                  disabled={!afford}
                  onClick={() => { setSelected(d.id); setError(""); setNotice(""); }}
                  className="font-display mt-1.5 rounded-lg px-3 py-1.5 text-base font-bold text-white disabled:opacity-40"
                  style={{ background: "var(--accent)" }}
                >
                  {afford ? "Contratar" : "Sem caixa"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* --------------------------- CATEGORIAS DE BASE --------------------------- */

function JuniorsPanel({ state, team }: { state: State; team: Team }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const sign = useMutation({
    mutationFn: async (juniorId: string) => await api.signAcademy({ juniorId }),
    onSuccess: () => { setNotice("Piloto assinado com a academia! Ele evolui mais rápido e rende melhor na base."); refresh(); },
    onError: (e) => setError(e instanceof Error ? e.message : "Falha ao assinar com a academia."),
  });
  const release = useMutation({
    mutationFn: async (juniorId: string) => await api.releaseAcademy({ juniorId }),
    onSuccess: () => { setNotice("Piloto liberado da academia."); refresh(); },
    onError: (e) => setError(e instanceof Error ? e.message : "Falha ao liberar o piloto."),
  });

  const academy = state.juniors.filter((j) => j.academy);
  const ACADEMY_FEE = 1.5;

  const seriesBlock = (series: "F2" | "F3", title: string, desc: string) => {
    const rows = state.juniors.filter((j) => j.series === series).sort((a, b) => b.points - a.points || b.wins - a.wins);
    return (
      <section className="mt-5">
        <h2 className="font-display text-2xl font-bold uppercase">{title}</h2>
        <p className="text-xs text-[var(--dim)]">{desc}</p>
        <div className="mt-2 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {rows.map((j, i) => (
            <div key={j.id} className="flex items-center gap-2.5 border-b border-[var(--border)] px-3 py-2.5 last:border-0"
              style={j.academy ? { background: "color-mix(in srgb, var(--accent) 10%, transparent)" } : undefined}>
              <PosBadge pos={i + 1} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{j.name} {j.academy && <span style={{ color: "var(--accent)" }}>★ sua academia</span>}</p>
                <p className="text-xs text-[var(--dim)]">{j.nationality} • {j.age} anos • {j.wins} vitórias</p>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  <span className="w-16 text-[var(--dim)]">Potencial</span>
                  <Bar value={j.talent} color={j.academy ? team.color : "var(--dim)"} />
                  <span className="tabular w-6 text-right font-semibold">{j.talent}</span>
                </div>
              </div>
              <span className="font-display tabular shrink-0 text-xl font-bold">{j.points} <span className="text-xs font-medium text-[var(--dim)]">pts</span></span>
              {j.academy ? (
                <button aria-label={`Liberar ${j.name} da academia`} disabled={release.isPending}
                  onClick={() => { setError(""); setNotice(""); release.mutate(j.id); }}
                  className="font-display shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-bold disabled:opacity-40" style={{ background: "var(--surface2)" }}>
                  Liberar
                </button>
              ) : (
                <button aria-label={`Contratar ${j.name} para a academia por ${money(ACADEMY_FEE)}`} disabled={sign.isPending || academy.length >= 2 || team.budget < ACADEMY_FEE}
                  onClick={() => { setError(""); setNotice(""); sign.mutate(j.id); }}
                  className="font-display shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-bold text-white disabled:opacity-40" style={{ background: "var(--accent)" }}>
                  Academia
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div>
      <p className="text-sm text-[var(--dim)]">
        A <strong className="text-[var(--text)]">Fórmula 2</strong> e a <strong className="text-[var(--text)]">Fórmula 3</strong> correm uma etapa a cada GP da F1.
        No fim da temporada, o <strong className="text-[var(--text)]">top 3 da F2 sobe para o mercado da Fórmula 1</strong> e o top 3 da F3 sobe para a F2.
        Como a carreira dura anos, os veteranos da F1 <strong className="text-[var(--text)]">se aposentam</strong> e toda temporada entra uma
        <strong className="text-[var(--text)]"> nova geração de novatos com nomes fictícios e nacionalidades diferentes</strong> na F3 — quem estagna na base também sai, abrindo espaço para os próximos.
      </p>
      <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-display text-xl font-bold uppercase">Sua academia de jovens</h2>
        <p className="mt-0.5 text-xs text-[var(--dim)]">
          Até 2 pilotos, taxa única de {money(ACADEMY_FEE)} por assinatura. Quem está na academia rende um pouco mais na base e evolui mais rápido entre temporadas.
          Academia hoje: <strong className="text-[var(--text)]">{academy.length}/2</strong>{academy.length ? ` — ${academy.map((j) => `${j.name} (${j.series})`).join(", ")}` : ""}.
        </p>
        {error && <p className="mt-2 text-sm text-[var(--bad)]">{error}</p>}
        {notice && <p className="mt-2 text-sm text-[var(--good)]">{notice}</p>}
      </div>
      {seriesBlock("F2", "Fórmula 2", "A um passo da F1: os três primeiros no fim da temporada viram agentes livres no mercado principal.")}
      {seriesBlock("F3", "Fórmula 3", "Onde nascem os talentos: os três primeiros sobem para a Fórmula 2 na temporada seguinte.")}
    </div>
  );
}

/* ------------------------------- CALENDAR ------------------------------- */

function CalendarPanel({ state }: { state: State }) {
  const queryClient = useQueryClient();
  const [openRound, setOpenRound] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [gp, setGp] = useState("");
  const [circuit, setCircuit] = useState("");
  const [country, setCountry] = useState("");
  const [type, setType] = useState<"downforce" | "highspeed" | "balanced" | "street">("balanced");
  const [lengthKm, setLengthKm] = useState("");
  const [laps, setLaps] = useState("");
  const [lapsTouched, setLapsTouched] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const byRound = new Map(state.history.filter((h) => h.season === state.season).map((h) => [h.round, h]));
  const typeLabel: Record<string, string> = { downforce: "Pressão aero", highspeed: "Alta velocidade", street: "Rua", balanced: "Equilibrada" };

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const addRace = useMutation({
    mutationFn: async () => await api.addCustomRace({
      gp: gp.trim(), circuit: circuit.trim(), country: country.trim(), type,
      laps: Number(laps), circuitLengthKm: lengthKm ? Number(lengthKm) : null,
    }),
    onSuccess: () => { setNotice("Seu GP entrou no calendário desta temporada e das próximas!"); setError(""); setGp(""); setCircuit(""); setCountry(""); setLaps(""); setLengthKm(""); setLapsTouched(false); setShowForm(false); refresh(); },
    onError: (e) => setError(e instanceof Error ? e.message : "Não foi possível criar o GP."),
  });
  const removeRace = useMutation({
    mutationFn: async (customId: string) => await api.removeCustomRace({ customId }),
    onSuccess: () => { setNotice("GP personalizado removido."); setError(""); refresh(); },
    onError: (e) => setError(e instanceof Error ? e.message : "Não foi possível remover o GP."),
  });

  const len = Number(lengthKm);
  const suggested = len >= 1.5 && len <= 25 ? Math.max(30, Math.min(200, Math.round((type === "street" ? 300 : 305) / len))) : null;
  const effectiveLaps = lapsTouched && laps ? Number(laps) : suggested;
  const totalKm = len && effectiveLaps ? Math.round(len * effectiveLaps) : null;
  const formReady = gp.trim().length >= 3 && circuit.trim().length >= 2 && country.trim().length >= 2 && !!effectiveLaps && effectiveLaps >= 20 && effectiveLaps <= 250;

  return (
    <div>
      <p className="text-sm text-[var(--dim)]">
        Calendário com <strong className="text-[var(--text)]">{state.calendar.length} etapas</strong>: os 30 GPs oficiais — cada um com o <strong className="text-[var(--text)]">número real de voltas</strong> da corrida de verdade — mais os GPs que você criar.
        Destaques: <strong className="text-[var(--text)]">500 Milhas de Indianápolis</strong> (etapa especial, 200 voltas no oval, prêmio maior) e <strong className="text-[var(--text)]">6 fins de semana Sprint</strong> (China, Miami, Bélgica, EUA, Brasil e Catar).
      </p>
      {error && <p className="mt-2 text-sm text-[var(--bad)]">{error}</p>}
      {notice && <p className="mt-2 text-sm text-[var(--good)]">{notice}</p>}

      <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold uppercase">Criar meu Grande Prêmio</h2>
          <button aria-label={showForm ? "Fechar formulário de criação de GP" : "Abrir formulário de criação de GP"} onClick={() => setShowForm(!showForm)} className="font-display shrink-0 rounded-lg px-3 py-1.5 text-base font-bold text-white" style={{ background: "var(--accent)" }}>
            {showForm ? "Fechar" : "✦ Novo GP"}
          </button>
        </div>
        <p className="mt-0.5 text-xs text-[var(--dim)]">Seu GP entra como última etapa desta temporada e fica no calendário das próximas (máx. 8 GPs criados). As voltas seguem a regra real da F1: a corrida tem cerca de 305 km, então voltas ≈ 305 ÷ comprimento do circuito.</p>
        {showForm && (
          <div className="mt-3 space-y-3">
            <div>
              <label htmlFor="cg-gp" className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Nome do GP</label>
              <input id="cg-gp" {...FIELDS.addCustomRace.gp} value={gp} onChange={(e) => setGp(e.target.value)} placeholder="Ex.: GP do Rio de Janeiro" className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="cg-circuit" className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Circuito</label>
                <input id="cg-circuit" {...FIELDS.addCustomRace.circuit} value={circuit} onChange={(e) => setCircuit(e.target.value)} placeholder="Ex.: Autódromo do Galeão" className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base" />
              </div>
              <div>
                <label htmlFor="cg-country" className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">País</label>
                <input id="cg-country" {...FIELDS.addCustomRace.country} value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Ex.: Brasil" className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base" />
              </div>
            </div>
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Características da pista</span>
              <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-label="Características da pista">
                {([["downforce", "Pressão aero", "curvas rápidas, aero manda"], ["highspeed", "Alta velocidade", "retas longas, motor manda"], ["balanced", "Equilibrada", "um pouco de tudo"], ["street", "Rua", "muros perto, chassi e cuidado"]] as const).map(([id, label, hint]) => (
                  <button key={id} aria-label={`Pista ${label}`} onClick={() => setType(id)} className="rounded-lg border px-2 py-2 text-left" style={{ borderColor: type === id ? "var(--accent2)" : "var(--border)", background: type === id ? "var(--surface2)" : "transparent", borderWidth: type === id ? 2 : 1 }}>
                    <span className="font-display block text-base font-bold leading-none">{label}</span>
                    <span className="text-[11px] text-[var(--dim)]">{hint}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="cg-len" className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Comprimento do circuito (km)</label>
                <input id="cg-len" {...FIELDS.addCustomRace.circuitLengthKm} step={0.001} value={lengthKm} onChange={(e) => { setLengthKm(e.target.value); setLapsTouched(false); }} placeholder="Ex.: 4,309 (Interlagos)" className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base" />
              </div>
              <div>
                <label htmlFor="cg-laps" className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Voltas da corrida</label>
                <input id="cg-laps" {...FIELDS.addCustomRace.laps} type="number" value={lapsTouched ? laps : (suggested ? String(suggested) : laps)} onChange={(e) => { setLaps(e.target.value); setLapsTouched(true); }} placeholder={suggested ? String(suggested) : "Ex.: 71"} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base" />
              </div>
            </div>
            <p className="text-xs text-[var(--dim)]">
              {suggested
                ? <>Sugestão realista: <strong className="text-[var(--text)]">{suggested} voltas</strong> (≈305 km ÷ {len} km).{totalKm ? <> Com {effectiveLaps} voltas, a corrida terá <strong className="text-[var(--text)]">{totalKm} km</strong> no total.</> : ""} Referências reais: Interlagos 4,309 km → 71 voltas • Mônaco 3,337 km → 78 voltas • Indianápolis 4,023 km → 200 voltas (500 milhas).</>
                : "Informe o comprimento do circuito para calcularmos as voltas realistas (≈305 km de corrida, como na F1 de verdade), ou digite as voltas direto."}
            </p>
            <button aria-label="Adicionar meu GP ao calendário" disabled={!formReady || addRace.isPending} onClick={() => addRace.mutate()} className="font-display w-full rounded-xl py-3 text-lg font-bold uppercase text-white disabled:opacity-40" style={{ background: "var(--accent)" }}>
              {addRace.isPending ? "Registrando na FIA…" : formReady ? `Adicionar ${gp.trim()} ao calendário →` : "Preencha nome, circuito, país e voltas"}
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 space-y-2.5">
        {state.calendar.map((race) => {
          const rec = byRound.get(race.round);
          const isNext = state.round === race.round - 1;
          const open = openRound === race.round;
          return (
            <div key={`${race.round}-${race.gp}`} className="overflow-hidden rounded-xl border bg-[var(--surface)]" style={{ borderColor: race.special ? "var(--accent2)" : isNext ? "var(--accent)" : "var(--border)", borderWidth: race.special || isNext ? 2 : 1 }}>
              <button
                aria-label={`${rec ? "Ver resultado de" : "Detalhes de"} ${race.gp}`}
                onClick={() => rec && setOpenRound(open ? null : race.round)}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span className="font-display tabular w-9 shrink-0 text-center text-xl font-bold text-[var(--dim)]">{String(race.round).padStart(2, "0")}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-display truncate text-xl font-bold uppercase leading-tight">{race.gp} {isNext && <span className="text-sm" style={{ color: "var(--accent)" }}>• próxima</span>}</p>
                  <p className="text-xs text-[var(--dim)]">{race.circuit} — {race.country} • {race.laps} voltas • {typeLabel[race.type]}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {race.special && <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: "var(--accent2)", color: "#14161a" }}>★ ESPECIAL — 500 MILHAS NO OVAL</span>}
                    {race.sprint && <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: "var(--accent)" }}>⚡ SPRINT</span>}
                    {race.customId && <span className="rounded-full bg-[var(--surface2)] px-2 py-0.5 text-[11px] font-bold">✦ CRIADO POR VOCÊ</span>}
                  </div>
                </div>
                {rec ? (
                  <div className="shrink-0 text-right">
                    <div className="text-sm font-semibold">🏆 {rec.winnerCode}</div>
                    <div className="text-xs text-[var(--dim)]">{rec.playerBestPos ? `sua melhor: P${rec.playerBestPos}` : "sem chegada"}</div>
                  </div>
                ) : (
                  <span className="shrink-0 text-xs text-[var(--dim)]">{isNext ? "a disputar" : "—"}</span>
                )}
              </button>
              {race.customId && (
                <div className="border-t border-[var(--border)] px-3 py-2">
                  <button aria-label={`Remover ${race.gp} do calendário`} disabled={removeRace.isPending} onClick={() => race.customId && removeRace.mutate(race.customId)} className="text-xs font-semibold text-[var(--bad)] disabled:opacity-40">
                    Remover este GP do calendário
                  </button>
                </div>
              )}
              {open && rec && (
                <div className="border-t border-[var(--border)] px-2 py-2">
                  <RaceTable record={rec} playerTeamId={state.playerTeamId} teams={state.teams} />
                  <WeekendDetails record={rec} playerTeamId={state.playerTeamId} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {state.history.filter((h) => h.season !== state.season).length > 0 && (
        <p className="pt-2 text-center text-xs text-[var(--dim)]">Resultados de temporadas anteriores ficam registrados no diário e na galeria de campeões.</p>
      )}
    </div>
  );
}
