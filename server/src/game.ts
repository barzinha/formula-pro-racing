// Catálogo inicial e motor de simulação do F1 Manager.
// Equipes e pilotos fictícios inspirados no grid real (sem afiliação oficial).

export type CarStats = { aero: number; engine: number; chassis: number; reliability: number };
export type Driver = {
  id: string; name: string; code: string; nationality: string; age: number;
  pace: number; racecraft: number; consistency: number;
  teamId: string | null; salary: number; // US$ mi / ano
  points: number; wins: number; podiums: number; dnfs: number; contractYears: number;
  careerWins: number; careerPodiums: number; titles: number; // acumulado de toda a carreira (não zera entre temporadas)
};
export type Team = {
  id: string; name: string; short: string; color: string; country: string;
  budget: number; // US$ mi (caixa do jogador / estimativa IA)
  points: number; wins: number; car: CarStats; facilities: number; // 40-99
  principalName: string; principalRating: number; // chefe de equipe (gestão)
  engineerName: string; engineerRating: number; // engenheiro-chefe
  engineSupplier: string; // fabricante de motor
  tireBrand: string; tireGrip: number; tireDurability: number; // marca de pneus
};
export type RaceType = "downforce" | "highspeed" | "balanced" | "street";
export type RaceDef = {
  round: number; gp: string; circuit: string; country: string; type: RaceType; laps: number;
  lengthKm?: number; // comprimento REAL do circuito (km) — base da cronometragem
  avgSpeedKmh?: number; // velocidade média real de corrida no circuito (km/h)
  special?: boolean; // etapa especial (500 Milhas de Indianápolis): prêmio maior e risco extra no oval
  sprint?: boolean; // fim de semana com corrida Sprint (formato vigente da F1)
  customId?: string; // preenchido quando é um GP criado pelo usuário
};
export type CustomRace = {
  id: string; gp: string; circuit: string; country: string; type: RaceType; laps: number;
  circuitLengthKm: number | null; // comprimento informado na criação (base da distância realista)
};
export type RaceResultRow = {
  pos: number; driverId: string; driverCode: string; driverName: string; teamId: string; teamShort: string;
  points: number; dnf: boolean; fastestLap: boolean; grid: number; gain: number;
  gap?: number | null; // segundos atrás do vencedor (0 = vencedor); null = abandono ou registro antigo
  totalTime?: number | null; // tempo total de prova do vencedor (s); null nos demais
};
export type PracticeRow = { pos: number; driverId: string; driverCode: string; teamShort: string; time?: number }; // time: melhor volta da sessão (s)
export type PracticeSession = { session: "FP1" | "FP2" | "FP3"; top: PracticeRow[]; player: { driverCode: string; pos: number }[] };
export type QualiRow = { pos: number; driverId: string; driverCode: string; driverName: string; teamId: string; teamShort: string; segment: "Q1" | "Q2" | "Q3"; time?: number }; // time: melhor volta da classificação (s)
export type SprintRow = { pos: number; driverId: string; driverCode: string; driverName: string; teamId: string; teamShort: string; points: number; dnf: boolean };
export type RaceRecord = {
  season: number; round: number; gp: string; circuit: string;
  winnerCode: string; playerBestPos: number | null; results: RaceResultRow[];
  strategyNote: string;
  // Fim de semana no formato vigente da F1 (registros antigos podem não ter estes campos)
  practice?: PracticeSession[];
  qualifying?: QualiRow[];
  sprint?: { results: SprintRow[] } | null;
  sprintWeekend?: boolean;
  special?: boolean;
  baseLapTime?: number; // tempo de volta de referência do circuito (s), base da cronometragem
  weather?: RaceWeatherSummary; // chuva, bandeiras e neutralizações da prova (registros antigos não têm)
};
export type Compound = "soft" | "medium" | "hard" | "intermediate" | "wet";
export type Strategy = { compound: Compound; stops: 1 | 2; aggression: "conservative" | "balanced" | "aggressive" };

/* ---------------- Chuva, safety car e bandeiras ----------------
   Cada GP tem previsão do tempo (chance de chuva pelo clima do circuito).
   Na corrida, a pista molha e seca volta a volta: o composto certo (slick,
   intermediário ou chuva extrema) passa a valer tempo de verdade, acidentes
   e chuva forte chamam bandeira amarela, safety car virtual, safety car e
   até bandeira vermelha — com relargada em bandeira verde. */
export type WeatherCondition = "dry" | "damp" | "wet" | "heavy_rain";
export type FlagState = "green" | "yellow" | "double_yellow" | "virtual_safety_car" | "safety_car" | "red" | "chequered";
export type WeatherForecast = {
  season: number; round: number; gp: string;
  rainChance: number; // % de chance de chover durante o GP
  tempC: number; trackTempC: number; humidity: number; windKmh: number;
  headline: string; summary: string;
  recommendedCompound: Compound; // pneu de largada sugerido pela previsão
};
export type RaceWeatherSummary = {
  headline: string; summary: string;
  startCondition: WeatherCondition; peakWetness: number; // 0-100
  rainLaps: number; // voltas com pista molhada de verdade
  safetyCars: number; virtualSafetyCars: number; yellowFlags: number; redFlags: number;
  neutralizedLaps: number; forecastRainChance: number;
};

/* ---------------- Corrida ao vivo (tempo real) ---------------- */
export type LiveEvent = { lap: number; kind: "start" | "overtake" | "lead" | "pit_warning" | "pit" | "dnf" | "fastest" | "finish" | "lapped" | "weather" | "safety" | "flag"; text: string };
// Cronometragem real, em milésimos: times = tempo total de prova acumulado de
// cada carro; lapTimes = tempo daquela volta; gaps = diferença para o líder.
// lapsDown = quantas voltas o carro está atrás do líder (0 = mesma volta do
// líder; 1+ = retardatário, já tomou volta do líder). Todos alinhados com order.
export type LiveLap = {
  lap: number; order: string[]; gaps: number[]; times: number[]; lapTimes: number[]; lapsDown?: number[];
  weather?: WeatherCondition; wetness?: number; // pista molhada 0-100 nesta volta
  flag?: FlagState; // bandeira vigente nesta volta
  compounds?: Compound[]; // pneu de cada carro, alinhado com order
  pitStops?: string[]; // IDs dos pilotos que param nos boxes nesta volta
};
export type ComputedRace = {
  record: RaceRecord;
  driverStats: Record<string, { points: number; wins: number; podiums: number; dnfs: number }>;
  teamStats: Record<string, { points: number; wins: number }>;
  juniorStats: Record<string, { points: number; wins: number }>;
  sponsorEarned: Record<string, number>;
  financeEntries: FinanceEntry[]; // já na ordem de exibição (mais recente primeiro)
  budgetDelta: number;
  logLine: string;
  laps: LiveLap[];
  events: LiveEvent[];
  baseLapTime: number; // tempo de volta de referência do circuito (s)
  circuitKm: number; // comprimento do circuito (km)
  weather: RaceWeatherSummary;
  forecast: WeatherForecast;
};
export type LiveRaceData = {
  season: number; round: number; gp: string; circuit: string; country: string;
  totalLaps: number; special: boolean; sprintWeekend: boolean;
  circuitKm: number; baseLapTime: number;
  laps: LiveLap[]; events: LiveEvent[];
  computed: ComputedRace;
  weather?: RaceWeatherSummary;
  forecast?: WeatherForecast;
};
export type FinanceEntry = { label: string; amount: number; round: number; season: number };

export type JuniorDriver = {
  id: string; name: string; code: string; nationality: string; age: number;
  talent: number; // potencial 60-95
  series: "F2" | "F3";
  points: number; wins: number;
  academy: boolean; // contratado para a academia da equipe do jogador
};

export type SponsorPlacement = "sidepod" | "nose" | "rearwing" | "halo" | "frontwing" | "enginecover" | "none";
export const SPONSOR_PLACEMENTS: { id: SponsorPlacement; label: string }[] = [
  { id: "sidepod", label: "Lateral do carro (sidepod)" },
  { id: "enginecover", label: "Tampa do motor" },
  { id: "rearwing", label: "Asa traseira" },
  { id: "nose", label: "Bico" },
  { id: "halo", label: "Halo" },
  { id: "frontwing", label: "Asa dianteira" },
  { id: "none", label: "Não exibir no carro" },
];
export type SponsorTier = "title" | "major" | "minor";
export type SponsorOffer = {
  id: string;
  company: string;
  sector: string;
  tier: SponsorTier;
  color: string; // cor da marca, usada no carro e na aba de patrocínios
  annualValue: number; // US$ mi por temporada, pago em parcelas a cada GP
  signingBonus: number; // US$ mi pagos na assinatura
  durationSeasons: number; // duração do contrato em temporadas
  minPosition: number | null; // meta: terminar os Construtores nesta posição ou melhor; null = sem meta
  description: string;
};
export type ActiveSponsor = SponsorOffer & {
  seasonsRemaining: number; // temporadas restantes (inclui a atual)
  signedSeason: number;
  totalEarned: number; // US$ mi já recebidos deste patrocinador
};

/* ---------------- Carreira longa: aposentadorias e nova geração ----------------
   Como num jogo de carreira que dura anos (estilo Brasfoot), a cada virada de
   temporada os veteranos se aposentam de vez e uma nova geração de novatos
   fictícios — nomes inventados e nacionalidades variadas — entra pela F3. */
export type RetiredDriverInfo = {
  name: string; code: string; nationality: string; age: number;
  lastTeam: string; careerWins: number; careerPodiums: number; titles: number;
};
export type NewRookieInfo = { name: string; code: string; nationality: string; age: number; talent: number };
export type SeasonReview = {
  fromSeason: number; // temporada que acabou de terminar
  retired: RetiredDriverInfo[];
  rookies: NewRookieInfo[]; // nova geração que entrou na Fórmula 3
  graduates: string[]; // nomes que subiram da F2 para o mercado da F1
  promotions: string[]; // nomes que subiram da F3 para a F2
  driverChampion: string;
  constructorsChampion: string;
};

export type GameState = {
  version: number;
  season: number;
  round: number; // próximo GP (0-based); == calendar.length => fim de temporada
  playerTeamId: string;
  teams: Team[];
  drivers: Driver[];
  juniors: JuniorDriver[];
  activeSponsors: ActiveSponsor[];
  sponsorOffers: SponsorOffer[];
  livery: { primary: string; secondary: string; accent: string };
  sponsorPlacements: Record<string, SponsorPlacement>;
  customRaces: CustomRace[];
  liveRace: LiveRaceData | null; // corrida ao vivo em andamento (linha do tempo volta a volta)
  calendar: RaceDef[];
  history: RaceRecord[];
  lastRace: RaceRecord | null;
  finances: FinanceEntry[];
  champions: { season: number; driverName: string; driverCode: string; teamName: string; constructorsName: string }[];
  seasonReview: SeasonReview | null; // resumo da última virada de temporada (aposentadorias, promessas, nova geração)
  retiredGallery: RetiredDriverInfo[]; // pilotos que já se aposentaram nesta carreira (mais recentes primeiro)
  weatherForecast: WeatherForecast | null; // previsão do tempo do próximo GP (chuva, temperatura, pneu sugerido)
  log: string[];
};

export const POINTS_TABLE = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

// Calendário com 30 etapas. Voltas = número REAL de voltas de cada corrida
// (distância oficial de cada GP; Indianápolis: 200 voltas no oval de 2,5 milhas).
// lengthKm = comprimento real do circuito; avgSpeedKmh = velocidade média real
// de corrida nele. Juntos, eles geram os tempos de volta da cronometragem.
export const CALENDAR: RaceDef[] = [
  { round: 1, gp: "GP do Bahrein", circuit: "Sakhir", country: "Bahrein", type: "balanced", laps: 57, lengthKm: 5.412, avgSpeedKmh: 206 },
  { round: 2, gp: "GP da Arábia Saudita", circuit: "Jeddah Corniche", country: "Arábia Saudita", type: "street", laps: 50, lengthKm: 6.174, avgSpeedKmh: 241 },
  { round: 3, gp: "GP da Austrália", circuit: "Albert Park", country: "Austrália", type: "balanced", laps: 58, lengthKm: 5.278, avgSpeedKmh: 234 },
  { round: 4, gp: "GP do Japão", circuit: "Suzuka", country: "Japão", type: "downforce", laps: 53, lengthKm: 5.807, avgSpeedKmh: 215 },
  { round: 5, gp: "GP da China", circuit: "Shanghai International", country: "China", type: "balanced", laps: 56, lengthKm: 5.451, avgSpeedKmh: 204, sprint: true },
  { round: 6, gp: "GP de Miami", circuit: "Miami International Autodrome", country: "Estados Unidos", type: "street", laps: 57, lengthKm: 5.412, avgSpeedKmh: 214, sprint: true },
  { round: 7, gp: "GP da Emília-Romanha", circuit: "Imola", country: "Itália", type: "downforce", laps: 63, lengthKm: 4.909, avgSpeedKmh: 226 },
  { round: 8, gp: "GP de Mônaco", circuit: "Monte Carlo", country: "Mônaco", type: "street", laps: 78, lengthKm: 3.337, avgSpeedKmh: 158 },
  { round: 9, gp: "500 Milhas de Indianápolis", circuit: "Indianapolis Motor Speedway (oval)", country: "Estados Unidos", type: "highspeed", laps: 200, lengthKm: 4.023, avgSpeedKmh: 353, special: true },
  { round: 10, gp: "GP do Canadá", circuit: "Gilles Villeneuve", country: "Canadá", type: "balanced", laps: 70, lengthKm: 4.361, avgSpeedKmh: 206 },
  { round: 11, gp: "GP da Espanha", circuit: "Barcelona-Catalunha", country: "Espanha", type: "downforce", laps: 66, lengthKm: 4.657, avgSpeedKmh: 212 },
  { round: 12, gp: "GP da França", circuit: "Paul Ricard", country: "França", type: "balanced", laps: 53, lengthKm: 5.842, avgSpeedKmh: 221 },
  { round: 13, gp: "GP da Áustria", circuit: "Red Bull Ring", country: "Áustria", type: "highspeed", laps: 71, lengthKm: 4.318, avgSpeedKmh: 228 },
  { round: 14, gp: "GP da Grã-Bretanha", circuit: "Silverstone", country: "Inglaterra", type: "downforce", laps: 52, lengthKm: 5.891, avgSpeedKmh: 238 },
  { round: 15, gp: "GP da Hungria", circuit: "Hungaroring", country: "Hungria", type: "downforce", laps: 70, lengthKm: 4.381, avgSpeedKmh: 199 },
  { round: 16, gp: "GP da Bélgica", circuit: "Spa-Francorchamps", country: "Bélgica", type: "highspeed", laps: 44, lengthKm: 7.004, avgSpeedKmh: 235, sprint: true },
  { round: 17, gp: "GP da Holanda", circuit: "Zandvoort", country: "Holanda", type: "downforce", laps: 72, lengthKm: 4.259, avgSpeedKmh: 208 },
  { round: 18, gp: "GP da Alemanha", circuit: "Hockenheimring", country: "Alemanha", type: "highspeed", laps: 67, lengthKm: 4.574, avgSpeedKmh: 219 },
  { round: 19, gp: "GP da Itália", circuit: "Monza", country: "Itália", type: "highspeed", laps: 53, lengthKm: 5.793, avgSpeedKmh: 245 },
  { round: 20, gp: "GP do Portugal", circuit: "Algarve (Portimão)", country: "Portugal", type: "downforce", laps: 66, lengthKm: 4.653, avgSpeedKmh: 209 },
  { round: 21, gp: "GP do Azerbaijão", circuit: "Baku City Circuit", country: "Azerbaijão", type: "street", laps: 51, lengthKm: 6.003, avgSpeedKmh: 207 },
  { round: 22, gp: "GP de Singapura", circuit: "Marina Bay", country: "Singapura", type: "street", laps: 62, lengthKm: 4.94, avgSpeedKmh: 174 },
  { round: 23, gp: "GP da Malásia", circuit: "Sepang", country: "Malásia", type: "balanced", laps: 56, lengthKm: 5.543, avgSpeedKmh: 210 },
  { round: 24, gp: "GP dos EUA", circuit: "Austin (COTA)", country: "Estados Unidos", type: "balanced", laps: 56, lengthKm: 5.513, avgSpeedKmh: 202, sprint: true },
  { round: 25, gp: "GP do México", circuit: "Hermanos Rodríguez", country: "México", type: "balanced", laps: 71, lengthKm: 4.304, avgSpeedKmh: 196 },
  { round: 26, gp: "GP do Brasil", circuit: "Interlagos", country: "Brasil", type: "balanced", laps: 71, lengthKm: 4.309, avgSpeedKmh: 212, sprint: true },
  { round: 27, gp: "GP de Las Vegas", circuit: "Strip Circuit", country: "Estados Unidos", type: "street", laps: 50, lengthKm: 6.201, avgSpeedKmh: 235 },
  { round: 28, gp: "GP da Turquia", circuit: "Istanbul Park", country: "Turquia", type: "downforce", laps: 58, lengthKm: 5.338, avgSpeedKmh: 218 },
  { round: 29, gp: "GP do Catar", circuit: "Lusail", country: "Catar", type: "balanced", laps: 57, lengthKm: 5.419, avgSpeedKmh: 226, sprint: true },
  { round: 30, gp: "GP de Abu Dhabi", circuit: "Yas Marina", country: "Emirados Árabes", type: "balanced", laps: 58, lengthKm: 5.281, avgSpeedKmh: 218 },
];

// Tempo de volta de referência (s) de um circuito: comprimento real ÷ velocidade
// média real de corrida. É a âncora de toda a cronometragem (voltas, gaps, totais).
export function baseLapSeconds(race: RaceDef): number {
  const km = race.special ? 4.023 : race.lengthKm ?? 305 / race.laps;
  const typeSpeed = race.special ? 353 : race.type === "highspeed" ? 238 : race.type === "downforce" ? 212 : race.type === "street" ? 185 : 210;
  return (km / (race.avgSpeedKmh ?? typeSpeed)) * 3600;
}

export function circuitKmOf(race: RaceDef): number {
  return race.special ? 4.023 : race.lengthKm ?? 305 / race.laps;
}

/* ---------------- Previsão do tempo de cada GP ----------------
   Determinística por temporada+etapa (a previsão que você vê antes da
   largada é a mesma que o motor usa na corrida), com o clima típico de
   cada circuito: Spa, Silverstone, Interlagos e Sepang molham fácil;
   Bahrein, Jeddah e Abu Dhabi quase nunca. */
function seededRng(seedText: string) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) { h ^= seedText.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const CLIMATE: Record<string, { rain: number; temp: number }> = {
  "Bahrein": { rain: 6, temp: 31 }, "Arábia Saudita": { rain: 5, temp: 33 }, "Austrália": { rain: 28, temp: 24 },
  "Japão": { rain: 42, temp: 21 }, "China": { rain: 34, temp: 22 }, "Estados Unidos": { rain: 26, temp: 27 },
  "Itália": { rain: 30, temp: 25 }, "Mônaco": { rain: 24, temp: 23 }, "Canadá": { rain: 40, temp: 22 },
  "Espanha": { rain: 22, temp: 26 }, "França": { rain: 32, temp: 24 }, "Áustria": { rain: 38, temp: 23 },
  "Inglaterra": { rain: 52, temp: 19 }, "Hungria": { rain: 30, temp: 28 }, "Bélgica": { rain: 58, temp: 18 },
  "Holanda": { rain: 44, temp: 19 }, "Alemanha": { rain: 42, temp: 21 }, "Portugal": { rain: 26, temp: 24 },
  "Azerbaijão": { rain: 14, temp: 27 }, "Singapura": { rain: 48, temp: 30 }, "Malásia": { rain: 62, temp: 31 },
  "México": { rain: 24, temp: 24 }, "Brasil": { rain: 50, temp: 26 }, "Turquia": { rain: 30, temp: 23 },
  "Catar": { rain: 6, temp: 32 }, "Emirados Árabes": { rain: 5, temp: 31 },
};
export const COMPOUND_LABEL: Record<Compound, string> = {
  soft: "macios", medium: "médios", hard: "duros", intermediate: "intermediários", wet: "chuva extrema",
};
export function forecastForRace(season: number, race: RaceDef): WeatherForecast {
  const rng = seededRng(`tempo-${season}-${race.round}-${race.gp}`);
  const gpClimate: Record<string, { rain: number; temp: number }> = {
    "GP de Las Vegas": { rain: 8, temp: 18 }, "GP de Miami": { rain: 36, temp: 29 },
    "GP dos EUA": { rain: 24, temp: 27 }, "500 Milhas de Indianápolis": { rain: 34, temp: 26 },
    "GP da Bélgica": { rain: 60, temp: 18 }, "GP do Brasil": { rain: 52, temp: 26 },
  };
  const climate = gpClimate[race.gp] ?? CLIMATE[race.country] ?? { rain: 30, temp: 24 };
  const rainChance = Math.max(3, Math.min(92, Math.round(climate.rain + (rng() - 0.5) * 36)));
  const tempC = Math.round(climate.temp + (rng() - 0.5) * 7 - rainChance * 0.045);
  const trackTempC = Math.round(tempC + 9 + rng() * 12 - rainChance * 0.11);
  const humidity = Math.round(Math.max(22, Math.min(96, 38 + rainChance * 0.55 + (rng() - 0.5) * 14)));
  const windKmh = Math.round(6 + rng() * 22 + (rainChance > 55 ? 7 : 0));
  const recommendedCompound: Compound = rainChance >= 78 ? "wet" : rainChance >= 45 ? "intermediate" : rainChance >= 28 ? "medium" : "soft";
  const headline = rainChance >= 75 ? "🌧️ Chuva forte no radar"
    : rainChance >= 55 ? "🌦️ Chuva provável durante a corrida"
    : rainChance >= 35 ? "⛅ Nuvens carregadas — pancadas possíveis"
    : rainChance >= 18 ? "🌤️ Tempo firme, com nuvens no horizonte"
    : "☀️ Céu limpo para a corrida";
  const summary = rainChance >= 75
    ? `A previsão é de pista molhada na maior parte da prova em ${race.circuit}. Intermediário ou chuva extrema na largada, e olho vivo: chuva forte demais pode chamar safety car e até bandeira vermelha.`
    : rainChance >= 55
      ? `Boa chance de a chuva aparecer no meio da corrida em ${race.circuit}. Quem largar de slick precisa de um plano B: a parada para intermediários na hora certa ganha a corrida.`
      : rainChance >= 35
        ? `O céu está instável sobre ${race.circuit}: pode ficar seco a corrida inteira ou cair uma pancada que vira a estratégia de cabeça para baixo.`
        : rainChance >= 18
          ? `Tempo predominantemente seco em ${race.circuit}, mas não guarde os intermediários: uma pancada isolada ainda é possível.`
          : `Sol e pista seca em ${race.circuit}. Corrida de slicks — o drama, se vier, vem de acidente, bandeira amarela e safety car.`;
  return { season, round: race.round, gp: race.gp, rainChance, tempC, trackTempC, humidity, windKmh, headline, summary, recommendedCompound };
}
export function conditionOfWetness(wetness: number): WeatherCondition {
  return wetness >= 72 ? "heavy_rain" : wetness >= 38 ? "wet" : wetness >= 16 ? "damp" : "dry";
}
export const CONDITION_LABEL: Record<WeatherCondition, string> = {
  dry: "☀️ Pista seca", damp: "🌦️ Pista úmida", wet: "🌧️ Pista molhada", heavy_rain: "⛈️ Chuva forte",
};
export const FLAG_LABEL: Record<FlagState, string> = {
  green: "🟢 Bandeira verde", yellow: "🟡 Bandeira amarela", double_yellow: "🟡🟡 Amarela dupla",
  virtual_safety_car: "🟠 Safety car virtual (VSC)", safety_car: "🟠 SAFETY CAR na pista",
  red: "🔴 BANDEIRA VERMELHA — corrida interrompida", chequered: "🏁 Bandeira quadriculada",
};

// Pontuação vigente da F1: GP paga os 10 primeiros; Sprint paga os 8 primeiros.
// Desde 2025 a volta mais rápida NÃO vale ponto extra (o bônus foi abolido).
export const SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1];
export const MAX_CUSTOM_RACES = 8;

// Distância oficial de corrida da F1 ≈ 305 km (Mônaco, exceção histórica, ≈ 260 km).
// Voltas realistas de um GP criado pelo usuário a partir do comprimento do circuito.
export function suggestedLaps(circuitLengthKm: number, type: RaceType): number {
  const target = type === "street" ? 300 : 305;
  return Math.max(30, Math.min(200, Math.round(target / circuitLengthKm)));
}

export function buildCalendar(customRaces: CustomRace[]): RaceDef[] {
  const base = CALENDAR.map((r) => ({ ...r }));
  const custom = customRaces.map((c) => ({
    round: 0, gp: c.gp, circuit: c.circuit, country: c.country, type: c.type, laps: c.laps, customId: c.id,
    lengthKm: c.circuitLengthKm ?? undefined,
  }));
  return [...base, ...custom].map((r, i) => ({ ...r, round: i + 1 }));
}

/* ---------------- Catálogos de criação de equipe ---------------- */

export type StaffOption = { id: string; name: string; rating: number; salary: number }; // salário US$ mi/ano
export type EngineSupplier = { id: string; name: string; power: number; fee: number }; // taxa anual US$ mi
export type TireBrand = { id: string; name: string; grip: number; durability: number };

export const PRINCIPAL_POOL: StaffOption[] = [
  { id: "p-marchetti", name: "Sofia Marchetti", rating: 89, salary: 6.5 },
  { id: "p-richards", name: "David Richards", rating: 87, salary: 5.5 },
  { id: "p-bianchi", name: "Clara Bianchi", rating: 86, salary: 5 },
  { id: "p-safran", name: "Otmar Safran", rating: 84, salary: 4 },
  { id: "p-steiner", name: "Günther Steiner", rating: 82, salary: 3.5 },
  { id: "p-almeida", name: "Ricardo Almeida", rating: 80, salary: 2.5 },
];

export const ENGINEER_POOL: StaffOption[] = [
  { id: "e-rossi", name: "Elena Rossi", rating: 90, salary: 3.8 },
  { id: "e-marshall", name: "Rob Marshall", rating: 88, salary: 3 },
  { id: "e-tavares", name: "Marcos Tavares", rating: 84, salary: 2 },
  { id: "e-ferreira", name: "Tomás Ferreira", rating: 83, salary: 1.8 },
  { id: "e-tanaka", name: "Yuki Tanaka", rating: 81, salary: 1.6 },
  { id: "e-meyer", name: "Lucas Meyer", rating: 78, salary: 1.2 },
];

export const ENGINE_SUPPLIERS: EngineSupplier[] = [
  { id: "eng-vermelha", name: "Vermelha Power", power: 92, fee: 18 },
  { id: "eng-prata", name: "Prata Motors", power: 91, fee: 16 },
  { id: "eng-touro", name: "Touro Powertrains", power: 90, fee: 14 },
  { id: "eng-general", name: "General Works", power: 88, fee: 11 },
  { id: "eng-japonesa", name: "Japonesa Dynamics", power: 87, fee: 9 },
  { id: "eng-alpes", name: "Alpes Engines", power: 84, fee: 6 },
  { id: "eng-generica", name: "Genérica Motors", power: 80, fee: 3 },
];

export const TIRE_BRANDS: TireBrand[] = [
  { id: "tire-veloz", name: "Veloz Pneus", grip: 93, durability: 74 },
  { id: "tire-equilibrio", name: "Equilíbrio Tyres", grip: 86, durability: 86 },
  { id: "tire-duramax", name: "DuraMax Racing", grip: 79, durability: 94 },
];

export const CREATION_FUND = 130; // US$ mi de investimento inicial da equipe nova
export const TEAM_COLORS = ["#E10600", "#FF8000", "#FFD60A", "#00A651", "#0093CC", "#3671C6", "#7B2CBF", "#E8002D", "#27F4D2", "#F2F3F5"];
export const TEAM_COUNTRIES = ["Brasil", "Itália", "Inglaterra", "Alemanha", "França", "Espanha", "Estados Unidos", "Japão", "Áustria", "Holanda", "Austrália", "Canadá", "México", "Suíça", "Coreia do Sul", "Índia", "China", "Emirados Árabes", "Portugal", "Argentina"];
// Equipe que cede o lugar quando o jogador cria a dele (a 15ª do grid)
export const FILLER_TEAM_ID = "australiana";

type TeamSeed = Omit<Team, "points" | "wins" | "budget"> & { budget: number };
const TEAM_SEEDS: TeamSeed[] = [
  { id: "vermelha", name: "Scuderia Vermelha", short: "VER", color: "#E8002D", country: "Itália", budget: 92, car: { aero: 93, engine: 91, chassis: 92, reliability: 88 }, facilities: 94, principalName: "Frédéric Lambert", principalRating: 88, engineerName: "Ricardo Adami", engineerRating: 87, engineSupplier: "Vermelha Power", tireBrand: "Veloz Pneus", tireGrip: 93, tireDurability: 74 },
  { id: "laranja", name: "Laranja Racing", short: "LAR", color: "#FF8000", country: "Inglaterra", budget: 88, car: { aero: 94, engine: 89, chassis: 93, reliability: 86 }, facilities: 92, principalName: "Andreas Weiss", principalRating: 91, engineerName: "William Joseph", engineerRating: 89, engineSupplier: "Prata Motors", tireBrand: "Equilíbrio Tyres", tireGrip: 86, tireDurability: 86 },
  { id: "touro", name: "Touro Racing", short: "TOU", color: "#3671C6", country: "Áustria", budget: 95, car: { aero: 92, engine: 90, chassis: 90, reliability: 90 }, facilities: 95, principalName: "Christian Brandt", principalRating: 92, engineerName: "Gianni Lamberti", engineerRating: 93, engineSupplier: "Touro Powertrains", tireBrand: "Veloz Pneus", tireGrip: 93, tireDurability: 74 },
  { id: "prata", name: "Flecha de Prata", short: "PRA", color: "#27F4D2", country: "Alemanha", budget: 90, car: { aero: 89, engine: 92, chassis: 88, reliability: 91 }, facilities: 93, principalName: "Tobias Wolf", principalRating: 93, engineerName: "Peter Banning", engineerRating: 90, engineSupplier: "Prata Motors", tireBrand: "Equilíbrio Tyres", tireGrip: 86, tireDurability: 86 },
  { id: "verde", name: "Verde Martin", short: "VMA", color: "#229971", country: "Inglaterra", budget: 74, car: { aero: 84, engine: 85, chassis: 83, reliability: 84 }, facilities: 85, principalName: "Michael Kranz", principalRating: 84, engineerName: "Tom Stallard", engineerRating: 85, engineSupplier: "Prata Motors", tireBrand: "DuraMax Racing", tireGrip: 79, tireDurability: 94 },
  { id: "azul", name: "Azul Alpes", short: "ALP", color: "#0093CC", country: "França", budget: 68, car: { aero: 81, engine: 82, chassis: 80, reliability: 82 }, facilities: 80, principalName: "Bruno Faria", principalRating: 80, engineerName: "Ciaran Pilbeam", engineerRating: 82, engineSupplier: "Alpes Engines", tireBrand: "Equilíbrio Tyres", tireGrip: 86, tireDurability: 86 },
  { id: "americana", name: "Americana F1", short: "AME", color: "#B6BABD", country: "Estados Unidos", budget: 55, car: { aero: 78, engine: 80, chassis: 77, reliability: 80 }, facilities: 74, principalName: "Ayumu Komatsu", principalRating: 83, engineerName: "Gary Cannon", engineerRating: 81, engineSupplier: "Vermelha Power", tireBrand: "DuraMax Racing", tireGrip: 79, tireDurability: 94 },
  { id: "touro-b", name: "Touro B", short: "TOB", color: "#5E8FAA", country: "Itália", budget: 58, car: { aero: 79, engine: 81, chassis: 79, reliability: 79 }, facilities: 76, principalName: "Laurent Mekis", principalRating: 85, engineerName: "Matteo Spini", engineerRating: 83, engineSupplier: "Touro Powertrains", tireBrand: "Veloz Pneus", tireGrip: 93, tireDurability: 74 },
  { id: "azul-w", name: "Azul Grove", short: "GRO", color: "#64C4FF", country: "Inglaterra", budget: 52, car: { aero: 77, engine: 79, chassis: 78, reliability: 77 }, facilities: 72, principalName: "James Vowels", principalRating: 86, engineerName: "Gaetan Jego", engineerRating: 80, engineSupplier: "Prata Motors", tireBrand: "Equilíbrio Tyres", tireGrip: 86, tireDurability: 86 },
  { id: "suica", name: "Suíça Racing", short: "SUI", color: "#52E252", country: "Suíça", budget: 48, car: { aero: 74, engine: 76, chassis: 74, reliability: 75 }, facilities: 68, principalName: "Alessandro Bravi", principalRating: 79, engineerName: "Beat Zehnder", engineerRating: 82, engineSupplier: "Vermelha Power", tireBrand: "DuraMax Racing", tireGrip: 79, tireDurability: 94 },
  { id: "japonesa", name: "Japonesa Racing", short: "JAP", color: "#E60012", country: "Japão", budget: 62, car: { aero: 80, engine: 84, chassis: 79, reliability: 83 }, facilities: 78, principalName: "Yusuke Hasegawa", principalRating: 82, engineerName: "Kenji Sato", engineerRating: 80, engineSupplier: "Japonesa Dynamics", tireBrand: "Equilíbrio Tyres", tireGrip: 86, tireDurability: 86 },
  { id: "coreana", name: "Coreana GP", short: "COR", color: "#7B2CBF", country: "Coreia do Sul", budget: 58, car: { aero: 79, engine: 82, chassis: 78, reliability: 80 }, facilities: 75, principalName: "Seok-Jin Han", principalRating: 78, engineerName: "David Kim", engineerRating: 77, engineSupplier: "Japonesa Dynamics", tireBrand: "Veloz Pneus", tireGrip: 93, tireDurability: 74 },
  { id: "indiana", name: "Índia Racing", short: "IND", color: "#FF9933", country: "Índia", budget: 50, car: { aero: 76, engine: 78, chassis: 75, reliability: 78 }, facilities: 70, principalName: "Vijay Sharma", principalRating: 76, engineerName: "Rohan Mehta", engineerRating: 75, engineSupplier: "Alpes Engines", tireBrand: "DuraMax Racing", tireGrip: 79, tireDurability: 94 },
  { id: "general", name: "General Racing", short: "GEN", color: "#3B4B8F", country: "Estados Unidos", budget: 66, car: { aero: 81, engine: 85, chassis: 80, reliability: 81 }, facilities: 79, principalName: "Michael Trent", principalRating: 81, engineerName: "Robert White", engineerRating: 79, engineSupplier: "General Works", tireBrand: "Equilíbrio Tyres", tireGrip: 86, tireDurability: 86 },
  { id: "australiana", name: "Australiana GP", short: "AUS", color: "#00843D", country: "Austrália", budget: 44, car: { aero: 73, engine: 75, chassis: 73, reliability: 76 }, facilities: 66, principalName: "Marcus Webb", principalRating: 77, engineerName: "Samuel Michael", engineerRating: 78, engineSupplier: "Genérica Motors", tireBrand: "DuraMax Racing", tireGrip: 79, tireDurability: 94 },
];

type DriverSeed = Omit<Driver, "points" | "wins" | "podiums" | "dnfs" | "contractYears" | "careerWins" | "careerPodiums" | "titles">;
const DRIVER_SEEDS: DriverSeed[] = [
  { id: "d-verst", name: "Max Verhoeven", code: "VER", nationality: "Holanda", age: 28, pace: 97, racecraft: 96, consistency: 95, teamId: "touro", salary: 55 },
  { id: "d-perez", name: "Sergio Prado", code: "PRA", nationality: "México", age: 35, pace: 84, racecraft: 85, consistency: 82, teamId: "touro", salary: 18 },
  { id: "d-leclerc", name: "Charles Leclercq", code: "LEC", nationality: "Mônaco", age: 28, pace: 95, racecraft: 92, consistency: 89, teamId: "vermelha", salary: 34 },
  { id: "d-hamilton", name: "Lewis Hamilton Jr.", code: "HAM", nationality: "Inglaterra", age: 40, pace: 91, racecraft: 95, consistency: 93, teamId: "vermelha", salary: 40 },
  { id: "d-norris", name: "Lando Norris", code: "NOR", nationality: "Inglaterra", age: 26, pace: 94, racecraft: 91, consistency: 90, teamId: "laranja", salary: 30 },
  { id: "d-piastri", name: "Oscar Piastri", code: "PIA", nationality: "Austrália", age: 24, pace: 92, racecraft: 90, consistency: 91, teamId: "laranja", salary: 20 },
  { id: "d-russell", name: "George Russell", code: "RUS", nationality: "Inglaterra", age: 27, pace: 91, racecraft: 89, consistency: 90, teamId: "prata", salary: 26 },
  { id: "d-antonelli", name: "Andrea Antonelli", code: "ANT", nationality: "Itália", age: 19, pace: 88, racecraft: 83, consistency: 80, teamId: "prata", salary: 6 },
  { id: "d-alonso", name: "Fernando Alonso", code: "ALO", nationality: "Espanha", age: 44, pace: 89, racecraft: 96, consistency: 92, teamId: "verde", salary: 22 },
  { id: "d-stroll", name: "Lance Stroll", code: "STR", nationality: "Canadá", age: 27, pace: 80, racecraft: 78, consistency: 79, teamId: "verde", salary: 10 },
  { id: "d-gasly", name: "Pierre Gasly", code: "GAS", nationality: "França", age: 29, pace: 86, racecraft: 85, consistency: 84, teamId: "azul", salary: 12 },
  { id: "d-colapinto", name: "Franco Colapinto", code: "COL", nationality: "Argentina", age: 22, pace: 82, racecraft: 80, consistency: 78, teamId: "azul", salary: 4 },
  { id: "d-ocon", name: "Esteban Ocon", code: "OCO", nationality: "França", age: 29, pace: 84, racecraft: 83, consistency: 83, teamId: "americana", salary: 9 },
  { id: "d-bearman", name: "Oliver Bearman", code: "BEA", nationality: "Inglaterra", age: 20, pace: 83, racecraft: 81, consistency: 79, teamId: "americana", salary: 3 },
  { id: "d-tsunoda", name: "Yuki Tsunoda", code: "TSU", nationality: "Japão", age: 25, pace: 85, racecraft: 82, consistency: 78, teamId: "touro-b", salary: 7 },
  { id: "d-hadjar", name: "Isack Hadjar", code: "HAD", nationality: "França", age: 21, pace: 84, racecraft: 80, consistency: 77, teamId: "touro-b", salary: 3 },
  { id: "d-albon", name: "Alex Albon", code: "ALB", nationality: "Tailândia", age: 29, pace: 85, racecraft: 84, consistency: 85, teamId: "azul-w", salary: 8 },
  { id: "d-sainz", name: "Carlos Sainz", code: "SAI", nationality: "Espanha", age: 31, pace: 89, racecraft: 88, consistency: 89, teamId: "azul-w", salary: 16 },
  { id: "d-hulk", name: "Nico Hulkenberg", code: "HUL", nationality: "Alemanha", age: 38, pace: 83, racecraft: 84, consistency: 86, teamId: "suica", salary: 7 },
  { id: "d-bortoleto", name: "Gabriel Bortoleto", code: "BOR", nationality: "Brasil", age: 21, pace: 84, racecraft: 81, consistency: 80, teamId: "suica", salary: 3 },
  { id: "d-hirakawa", name: "Ryo Hirakawa", code: "HIR", nationality: "Japão", age: 31, pace: 83, racecraft: 82, consistency: 84, teamId: "japonesa", salary: 6 },
  { id: "d-ohta", name: "Kenta Ohta", code: "OHT", nationality: "Japão", age: 26, pace: 80, racecraft: 78, consistency: 79, teamId: "japonesa", salary: 3 },
  { id: "d-doohan", name: "Jack Doohan", code: "DOO", nationality: "Austrália", age: 22, pace: 82, racecraft: 80, consistency: 77, teamId: "coreana", salary: 4 },
  { id: "d-park", name: "Min-Jun Park", code: "PAR", nationality: "Coreia do Sul", age: 24, pace: 81, racecraft: 79, consistency: 80, teamId: "coreana", salary: 3 },
  { id: "d-daruvala", name: "Jehan Daruvala", code: "DAR", nationality: "Índia", age: 27, pace: 80, racecraft: 79, consistency: 81, teamId: "indiana", salary: 3 },
  { id: "d-maini", name: "Kush Maini", code: "MAI", nationality: "Índia", age: 25, pace: 81, racecraft: 80, consistency: 78, teamId: "indiana", salary: 3 },
  { id: "d-sargeant", name: "Logan Sargeant", code: "SAR", nationality: "Estados Unidos", age: 25, pace: 81, racecraft: 79, consistency: 76, teamId: "general", salary: 4 },
  { id: "d-crawford", name: "Jak Crawford", code: "CRA", nationality: "Estados Unidos", age: 20, pace: 82, racecraft: 80, consistency: 79, teamId: "general", salary: 3 },
  { id: "d-lawson", name: "Liam Lawson", code: "LAW", nationality: "Nova Zelândia", age: 23, pace: 85, racecraft: 84, consistency: 81, teamId: "australiana", salary: 7 },
  { id: "d-mansell", name: "Christian Mansell", code: "MAN", nationality: "Austrália", age: 20, pace: 78, racecraft: 76, consistency: 77, teamId: "australiana", salary: 2 },
  // Mercado / reservas
  { id: "d-drugovich", name: "Felipe Drugovich", code: "DRU", nationality: "Brasil", age: 25, pace: 82, racecraft: 80, consistency: 81, teamId: null, salary: 2 },
  { id: "d-pourchaire", name: "Théo Pourchaire", code: "POU", nationality: "França", age: 22, pace: 81, racecraft: 79, consistency: 78, teamId: null, salary: 2 },
  { id: "d-magnussen", name: "Kevin Magnussen", code: "MAG", nationality: "Dinamarca", age: 33, pace: 82, racecraft: 83, consistency: 80, teamId: null, salary: 5 },
  { id: "d-bottas", name: "Valtteri Bottas", code: "BOT", nationality: "Finlândia", age: 36, pace: 84, racecraft: 83, consistency: 87, teamId: null, salary: 6 },
  { id: "d-ricciardo", name: "Daniel Ricciardo", code: "RIC", nationality: "Austrália", age: 36, pace: 83, racecraft: 85, consistency: 79, teamId: null, salary: 6 },
  { id: "d-iwasa", name: "Ayumu Iwasa", code: "IWA", nationality: "Japão", age: 24, pace: 79, racecraft: 77, consistency: 76, teamId: null, salary: 1 },
  { id: "d-camara", name: "Rafael Câmara", code: "CAM", nationality: "Brasil", age: 20, pace: 80, racecraft: 78, consistency: 79, teamId: null, salary: 1 },
  { id: "d-beganovic", name: "Dino Beganovic", code: "BEG", nationality: "Suécia", age: 21, pace: 79, racecraft: 77, consistency: 78, teamId: null, salary: 1 },
  { id: "d-lindberg", name: "Arvid Lindberg", code: "LIN", nationality: "Inglaterra", age: 18, pace: 79, racecraft: 76, consistency: 74, teamId: null, salary: 1 },
  { id: "d-goethe", name: "Oliver Goethe", code: "GOE", nationality: "Alemanha", age: 21, pace: 78, racecraft: 77, consistency: 77, teamId: null, salary: 1 },
];

type JuniorSeed = Omit<JuniorDriver, "points" | "wins" | "academy">;
const JUNIOR_SEEDS: JuniorSeed[] = [
  // Fórmula 2
  { id: "j2-fornaroli", name: "Leonardo Fornaroli", code: "FOR", nationality: "Itália", age: 21, talent: 85, series: "F2" },
  { id: "j2-martins", name: "Victor Martins", code: "MAR", nationality: "França", age: 24, talent: 84, series: "F2" },
  { id: "j2-dunne", name: "Alex Dunne", code: "DUN", nationality: "Irlanda", age: 20, talent: 84, series: "F2" },
  { id: "j2-verschoor", name: "Richard Verschoor", code: "VES", nationality: "Holanda", age: 25, talent: 83, series: "F2" },
  { id: "j2-browning", name: "Luke Browning", code: "BRO", nationality: "Inglaterra", age: 23, talent: 82, series: "F2" },
  { id: "j2-mini", name: "Gabriele Minì", code: "MIN", nationality: "Itália", age: 20, talent: 82, series: "F2" },
  { id: "j2-marti", name: "Pepe Martí", code: "MTI", nationality: "Espanha", age: 20, talent: 81, series: "F2" },
  { id: "j2-stanek", name: "Roman Stanek", code: "STA", nationality: "Rep. Tcheca", age: 21, talent: 80, series: "F2" },
  { id: "j2-durksen", name: "Joshua Durksen", code: "DUR", nationality: "Paraguai", age: 22, talent: 80, series: "F2" },
  { id: "j2-montoya", name: "Sebastián Montoya", code: "MON", nationality: "Colômbia", age: 20, talent: 79, series: "F2" },
  { id: "j2-villagomez", name: "Rafael Villagómez", code: "VIL", nationality: "México", age: 24, talent: 78, series: "F2" },
  { id: "j2-cordeel", name: "Amaury Cordeel", code: "COR", nationality: "Bélgica", age: 23, talent: 77, series: "F2" },
  // Fórmula 3
  { id: "j3-tsolov", name: "Nikola Tsolov", code: "TSO", nationality: "Bulgária", age: 19, talent: 81, series: "F3" },
  { id: "j3-ugochukwu", name: "Ugo Ugochukwu", code: "UGO", nationality: "Estados Unidos", age: 18, talent: 80, series: "F3" },
  { id: "j3-boya", name: "Mari Boya", code: "BOY", nationality: "Espanha", age: 21, talent: 79, series: "F3" },
  { id: "j3-tramnitz", name: "Tim Tramnitz", code: "TRA", nationality: "Alemanha", age: 21, talent: 79, series: "F3" },
  { id: "j3-stromsted", name: "Noah Stromsted", code: "STO", nationality: "Dinamarca", age: 18, talent: 78, series: "F3" },
  { id: "j3-stenshorne", name: "Martinius Stenshorne", code: "STE", nationality: "Noruega", age: 19, talent: 78, series: "F3" },
  { id: "j3-taponen", name: "Tuukka Taponen", code: "TAP", nationality: "Finlândia", age: 19, talent: 78, series: "F3" },
  { id: "j3-wurz", name: "Charlie Wurz", code: "WUR", nationality: "Áustria", age: 20, talent: 77, series: "F3" },
  { id: "j3-inthraphuvasak", name: "Tasanapol Inthraphuvasak", code: "INT", nationality: "Tailândia", age: 20, talent: 77, series: "F3" },
  { id: "j3-wharton", name: "James Wharton", code: "WHA", nationality: "Austrália", age: 19, talent: 76, series: "F3" },
  { id: "j3-delpino", name: "Bruno del Pino", code: "PIN", nationality: "Espanha", age: 19, talent: 76, series: "F3" },
  { id: "j3-shields", name: "Cian Shields", code: "SHI", nationality: "Inglaterra", age: 20, talent: 75, series: "F3" },
];

// Nova geração: nomes 100% fictícios combinados de listas por nacionalidade.
// A cada temporada a Fórmula 3 recebe novatos de países diferentes, como num
// jogo de carreira longo: nenhum deles é um piloto de verdade — o nome é
// montado na hora e nunca repete o de quem já está (ou já esteve) no jogo.
const ROOKIE_POOLS: { nationality: string; first: string[]; last: string[] }[] = [
  { nationality: "Brasil", first: ["Enzo", "Caio", "Thiago", "Rafael", "Bruno", "Heitor"], last: ["Silveira", "Monteiro", "Cardoso", "Ferreira", "Ribeiro", "Duarte", "Nogueira", "Barros"] },
  { nationality: "Itália", first: ["Matteo", "Luca", "Marco", "Alessandro", "Davide", "Lorenzo"], last: ["Bianchi", "Ferraro", "Greco", "Marino", "Colombo", "Serra", "Vitale", "Romano"] },
  { nationality: "França", first: ["Hugo", "Théo", "Jules", "Nathan", "Arthur", "Raphaël"], last: ["Moreau", "Dubois", "Laurent", "Fabre", "Rousseau", "Perrin", "Girard", "Lambert"] },
  { nationality: "Alemanha", first: ["Finn", "Jonas", "Lukas", "Tim", "Niklas", "Leon"], last: ["Wagner", "Becker", "Hoffmann", "Koch", "Richter", "Klein", "Wolf", "Neumann"] },
  { nationality: "Espanha", first: ["Álvaro", "Diego", "Pablo", "Javier", "Adrián", "Marcos"], last: ["Ferrer", "Navarro", "Serrano", "Molina", "Ortiz", "Cabrera", "Vidal", "Ramos"] },
  { nationality: "Inglaterra", first: ["Owen", "Harry", "Jack", "Oliver", "Freddie", "Archie"], last: ["Clarke", "Hughes", "Bennett", "Foster", "Chapman", "Reeves", "Barker", "Doyle"] },
  { nationality: "Holanda", first: ["Daan", "Bram", "Sven", "Thijs", "Joris", "Ruben"], last: ["Visser", "Janssen", "Bakker", "Meijer", "Smit", "Bos", "Vos", "Kok"] },
  { nationality: "Finlândia", first: ["Eetu", "Onni", "Aleksi", "Ville", "Juho", "Niilo"], last: ["Korhonen", "Laine", "Saarinen", "Niemi", "Koski", "Aho", "Rinne", "Lahti"] },
  { nationality: "Dinamarca", first: ["Magnus", "Emil", "Noah", "Mikkel", "Victor", "Oliver"], last: ["Jensen", "Nielsen", "Pedersen", "Andersen", "Holm", "Lund", "Dahl", "Friis"] },
  { nationality: "Suécia", first: ["Emil", "Hugo", "Albin", "Viktor", "Isak", "Olle"], last: ["Lindqvist", "Bergström", "Sundberg", "Holmberg", "Nyström", "Forsberg", "Lindgren", "Ekman"] },
  { nationality: "Noruega", first: ["Sander", "Even", "Henrik", "Jonas", "Magnus", "Elias"], last: ["Haugen", "Strand", "Berg", "Lie", "Moe", "Hagen", "Vik", "Aas"] },
  { nationality: "Áustria", first: ["Lukas", "Felix", "Maximilian", "Jakob", "Simon", "David"], last: ["Gruber", "Huber", "Moser", "Leitner", "Hofer", "Brunner", "Egger", "Pichler"] },
  { nationality: "Polônia", first: ["Kacper", "Jakub", "Mateusz", "Szymon", "Antoni", "Filip"], last: ["Kowalski", "Nowak", "Zieliński", "Wozniak", "Kozłowski", "Mazur", "Krawczyk", "Piotrowski"] },
  { nationality: "Rep. Tcheca", first: ["Adam", "Matěj", "Filip", "Tomáš", "David", "Ondřej"], last: ["Novak", "Dvořák", "Svoboda", "Procházka", "Kučera", "Marek", "Pokorný", "Urban"] },
  { nationality: "Hungria", first: ["Bence", "Máté", "Dániel", "Levente", "Ádám", "Zsombor"], last: ["Nagy", "Kovács", "Szabó", "Tóth", "Horváth", "Varga", "Kiss", "Molnár"] },
  { nationality: "Bélgica", first: ["Théo", "Lucas", "Arthur", "Noah", "Liam", "Jules"], last: ["Peeters", "Maes", "Jacobs", "Willems", "Claes", "Mertens", "Wouters", "Goossens"] },
  { nationality: "Irlanda", first: ["Cian", "Oisín", "Finn", "Liam", "Sean", "Conor"], last: ["Murphy", "Kelly", "Byrne", "Doyle", "Walsh", "Ryan", "Brennan", "Farrell"] },
  { nationality: "Portugal", first: ["Tiago", "Afonso", "Martim", "Duarte", "Rodrigo", "Gonçalo"], last: ["Costa", "Pereira", "Sousa", "Carvalho", "Mendes", "Rocha", "Pinto", "Teixeira"] },
  { nationality: "Japão", first: ["Ken", "Ren", "Haru", "Sora", "Yuto", "Daichi"], last: ["Nakamura", "Mori", "Hayashi", "Ogawa", "Fujita", "Okada", "Inoue", "Kimura"] },
  { nationality: "Coreia do Sul", first: ["Ji-ho", "Seo-joon", "Ha-rin", "Do-yun", "Jun-seo", "Tae-yang"], last: ["Kim", "Lee", "Choi", "Kang", "Cho", "Yoon", "Shin", "Lim"] },
  { nationality: "China", first: ["Wei", "Junjie", "Hao", "Ming", "Tao", "Feng"], last: ["Wang", "Zhang", "Liu", "Yang", "Huang", "Xu", "Sun", "Hu"] },
  { nationality: "Índia", first: ["Arjun", "Vihaan", "Advait", "Kabir", "Rohan", "Aarav"], last: ["Sharma", "Patel", "Iyer", "Reddy", "Nair", "Kulkarni", "Menon", "Chandra"] },
  { nationality: "Austrália", first: ["Jack", "Cooper", "Riley", "Mason", "Archie", "Hunter"], last: ["Walker", "Thompson", "Kelly", "Baker", "Mitchell", "Turner", "Reid", "Fraser"] },
  { nationality: "Nova Zelândia", first: ["Finn", "Jack", "Oscar", "Charlie", "Archie", "George"], last: ["McLeod", "Fraser", "Buchanan", "Sutherland", "Kerr", "Donnelly", "Rutherford", "Blake"] },
  { nationality: "Canadá", first: ["Liam", "Noah", "Lucas", "Ethan", "Owen", "Logan"], last: ["Tremblay", "Gagnon", "Smith", "Brown", "Roy", "Wilson", "Taylor", "Bouchard"] },
  { nationality: "Estados Unidos", first: ["Chase", "Cole", "Hunter", "Wyatt", "Blake", "Austin"], last: ["Walker", "Brooks", "Hayes", "Coleman", "Fletcher", "Sutton", "Pierce", "Garrett"] },
  { nationality: "México", first: ["Diego", "Santiago", "Emiliano", "Mateo", "Leonardo", "Andrés"], last: ["Herrera", "Mendoza", "Cárdenas", "Solís", "Villanueva", "Rosas", "Aguirre", "Camacho"] },
  { nationality: "Argentina", first: ["Santino", "Bautista", "Thiago", "Valentino", "Benjamín", "Joaquín"], last: ["Fernández", "Pereyra", "Acosta", "Giménez", "Sosa", "Cabrera", "Luna", "Ferreyra"] },
  { nationality: "Colômbia", first: ["Santiago", "Matías", "Samuel", "Emiliano", "Jerónimo", "Thiago"], last: ["Cárdenas", "Ospina", "Velásquez", "Restrepo", "Agudelo", "Salazar", "Mejía", "Quintero"] },
  { nationality: "África do Sul", first: ["Luan", "Divan", "Ruan", "Jayden", "Ethan", "Kian"], last: ["van der Merwe", "Botha", "Pretorius", "du Plessis", "Venter", "Kruger", "Nel", "Schoeman"] },
  { nationality: "Suíça", first: ["Noah", "Liam", "Matteo", "Levin", "Fabio", "Nevio"], last: ["Müller", "Keller", "Fischer", "Brunner", "Gerber", "Frei", "Wyss", "Baumann"] },
  { nationality: "Mônaco", first: ["Louis", "Raphaël", "Andrea", "Hugo", "Nathan", "Jules"], last: ["Pastor", "Cellario", "Biamonte", "Marsan", "Olivieri", "Lanteri", "Faraud", "Speranza"] },
];

// Siglas candidatas (3 letras) a partir do nome, para achar uma que ninguém usa.
function codeCandidates(last: string, first: string): string[] {
  const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z]/g, "").toUpperCase();
  const L = strip(last);
  const F = strip(first);
  const out: string[] = [];
  const push = (s: string) => { if (s.length === 3 && !out.includes(s)) out.push(s); };
  push(L.slice(0, 3));
  if (L.length > 3) { push(L.slice(0, 2) + L.charAt(3)); push(L.charAt(0) + L.slice(2, 4)); }
  if (L.length > 4) push(L.slice(0, 2) + L.charAt(4));
  push(F.charAt(0) + L.slice(0, 2));
  push(L.slice(0, 2) + F.charAt(0));
  return out;
}

// Sorteia um novato fictício: nome que não existe no jogo, sigla livre e
// nacionalidade de um dos países do sorteio.
function generateRookie(usedNames: Set<string>, usedCodes: Set<string>): { name: string; code: string; nationality: string } | null {
  const pools = [...ROOKIE_POOLS].sort(() => Math.random() - 0.5);
  for (const pool of pools) {
    for (let attempt = 0; attempt < 16; attempt++) {
      const first = pool.first[Math.floor(Math.random() * pool.first.length)] ?? "";
      const last = pool.last[Math.floor(Math.random() * pool.last.length)] ?? "";
      if (!first || !last) continue;
      const name = `${first} ${last}`;
      if (usedNames.has(name.toLowerCase())) continue;
      const code = codeCandidates(last, first).find((c) => !usedCodes.has(c));
      if (!code) continue;
      usedNames.add(name.toLowerCase());
      usedCodes.add(code);
      return { name, code, nationality: pool.nationality };
    }
  }
  return null;
}

export function seedJuniors(): JuniorDriver[] {
  return JUNIOR_SEEDS.map((j) => ({ ...j, points: 0, wins: 0, academy: false }));
}

/* ---------------- Patrocinadores ---------------- */

export const MAX_ACTIVE_SPONSORS = 4;
export const MAX_SPONSOR_OFFERS = 6;
export const SEEK_SPONSOR_COST = 0.8; // US$ mi para a equipe comercial buscar uma nova proposta

type SponsorSeed = {
  company: string; sector: string; tier: SponsorTier; color: string;
  baseAnnual: number; durationSeasons: number; description: string;
};

// Empresas fictícias que querem financiar equipes da F1 ampliada.
export const SPONSOR_POOL: SponsorSeed[] = [
  { company: "Banco Aurora", sector: "Financeiro", tier: "title", color: "#FFD60A", baseAnnual: 24, durationSeasons: 3, description: "Banco digital em expansão nas Américas. Quer o nome no bico do carro e o título de patrocinador master — e cobra resultado à altura." },
  { company: "NovaTech Sistemas", sector: "Tecnologia", tier: "title", color: "#3671C6", baseAnnual: 22, durationSeasons: 3, description: "Gigante de software e nuvem. Busca visibilidade global como patrocinadora master e acesso ao paddock para clientes VIP." },
  { company: "Volt Energy Drink", sector: "Bebidas energéticas", tier: "title", color: "#E10600", baseAnnual: 20, durationSeasons: 2, description: "Marca jovem e barulhenta: quer pintar o carro com suas cores e aparecer em todo conteúdo da equipe nas redes sociais." },
  { company: "AeroFuel", sector: "Combustíveis e energia", tier: "major", color: "#FF8000", baseAnnual: 14, durationSeasons: 2, description: "Fornecedora de combustíveis sustentáveis. Quer associar a marca à eficiência do motor e às paradas de box." },
  { company: "Prisma Linhas Aéreas", sector: "Aviação", tier: "major", color: "#0093CC", baseAnnual: 15, durationSeasons: 3, description: "Companhia aérea internacional. Oferece verba forte e quer a logo na asa traseira durante a turnê mundial da categoria." },
  { company: "Orion Telecom", sector: "Telecomunicações", tier: "major", color: "#7B2CBF", baseAnnual: 13, durationSeasons: 2, description: "Operadora de 5G que quer demonstrar sua rede nos circuitos e estampar a marca nas laterais do carro." },
  { company: "Vitalis Seguros", sector: "Seguros e saúde", tier: "major", color: "#00A651", baseAnnual: 12, durationSeasons: 3, description: "Seguradora tradicional, perfil conservador: paga bem, fica por anos, mas acompanha a tabela de Construtores de perto." },
  { company: "Serra Alta Café", sector: "Alimentos e bebidas", tier: "major", color: "#B5651D", baseAnnual: 11, durationSeasons: 2, description: "Marca brasileira de café premium querendo projeção internacional a partir do GP do Brasil, em Interlagos." },
  { company: "Lógika Transportes", sector: "Logística", tier: "minor", color: "#5E8FAA", baseAnnual: 7, durationSeasons: 2, description: "Empresa de logística que já transporta cargas da categoria e quer transformar a parceria em patrocínio visível." },
  { company: "Hotel Paraíso", sector: "Hotelaria e turismo", tier: "minor", color: "#27F4D2", baseAnnual: 8, durationSeasons: 2, description: "Rede de hotéis de luxo presente nas cidades do calendário. Quer receber a equipe e aparecer nos eventos de cada GP." },
  { company: "FitPro Nutrition", sector: "Esporte e nutrição", tier: "minor", color: "#52E252", baseAnnual: 6, durationSeasons: 1, description: "Marca de suplementos dos pilotos e da equipe de box. Contrato curto para testar o retorno da exposição." },
  { company: "Construtora Alicerce", sector: "Construção", tier: "minor", color: "#F2A541", baseAnnual: 6.5, durationSeasons: 2, description: "Construtora que ergue autódromos e fábricas. Quer o nome associado a projetos de longo prazo — como o da sua equipe." },
  { company: "Ótica Visão Clara", sector: "Varejo", tier: "minor", color: "#FF6B9D", baseAnnual: 5, durationSeasons: 1, description: "Rede de óticas em crescimento. Aposta pequena e sem meta de resultado: ideal para fechar o caixa no começo." },
  { company: "DuraParts Autopeças", sector: "Autopeças", tier: "minor", color: "#9AA3AF", baseAnnual: 5.5, durationSeasons: 2, description: "Fabricante de componentes que quer provar suas peças no ambiente mais exigente do automobilismo." },
];

function sponsorSlug(company: string) {
  return company.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function buildSponsorOffer(seed: SponsorSeed, season: number, prestige: number): SponsorOffer {
  const annualValue = Math.round(seed.baseAnnual * prestige * rand(0.9, 1.15) * 10) / 10;
  const signingBonus = Math.round(annualValue * rand(0.2, 0.35) * 10) / 10;
  // Meta de Construtores conforme o porte: master cobra mais, pequeno mal cobra.
  let minPosition: number | null;
  if (seed.tier === "title") minPosition = 4 + Math.floor(rand(0, 3)); // P4–P6 ou melhor
  else if (seed.tier === "major") minPosition = 7 + Math.floor(rand(0, 4)); // P7–P10 ou melhor
  else minPosition = Math.random() < 0.4 ? null : 11 + Math.floor(rand(0, 4)); // P11–P14 ou sem meta
  return {
    id: `sp-${sponsorSlug(seed.company)}-${season}-${Math.floor(Math.random() * 1000000)}`,
    company: seed.company, sector: seed.sector, tier: seed.tier, color: seed.color,
    annualValue, signingBonus, durationSeasons: seed.durationSeasons, minPosition,
    description: seed.description,
  };
}

// Gera propostas de empresas que ainda não patrocinam nem já fizeram proposta.
// prestige: multiplicador pela reputação da equipe (posição na última temporada / força do carro).
export function generateSponsorOffers(playerTeam: Team, season: number, excludeCompanies: string[], count: number, prestige = 1): SponsorOffer[] {
  const overall = (playerTeam.car.aero + playerTeam.car.engine + playerTeam.car.chassis) / 3;
  const carFactor = 0.8 + Math.max(0, overall - 70) * 0.02; // carro 75 ≈ 0,90x • carro 92 ≈ 1,24x
  const factor = Math.round(carFactor * prestige * 100) / 100;
  const excluded = new Set(excludeCompanies);
  const available = SPONSOR_POOL.filter((s) => !excluded.has(s.company));
  // Embaralha e garante variedade: no máximo 2 propostas master por leva
  const shuffled = [...available].sort(() => Math.random() - 0.5);
  const offers: SponsorOffer[] = [];
  let titles = 0;
  for (const seed of shuffled) {
    if (offers.length >= count) break;
    if (seed.tier === "title") {
      if (titles >= 2) continue;
      titles += 1;
    }
    offers.push(buildSponsorOffer(seed, season, factor));
  }
  return offers;
}

export function sponsorPrestigeForPosition(position: number): number {
  if (position <= 1) return 1.3;
  if (position <= 3) return 1.2;
  if (position <= 6) return 1.08;
  if (position <= 10) return 1;
  return 0.88;
}

export function catalog() {
  return {
    teams: TEAM_SEEDS.map((t) => ({
      ...t,
      drivers: DRIVER_SEEDS.filter((d) => d.teamId === t.id).map((d) => ({ id: d.id, name: d.name, code: d.code, pace: d.pace, age: d.age })),
      overall: Math.round((t.car.aero + t.car.engine + t.car.chassis) / 3),
    })),
    calendar: CALENDAR,
    creation: {
      fund: CREATION_FUND,
      colors: TEAM_COLORS,
      countries: TEAM_COUNTRIES,
      principals: PRINCIPAL_POOL,
      engineers: ENGINEER_POOL,
      engineSuppliers: ENGINE_SUPPLIERS,
      tireBrands: TIRE_BRANDS,
      // Pilotos livres + os dois da equipe que cede a vaga no grid
      driverPool: DRIVER_SEEDS
        .filter((d) => d.teamId === null || d.teamId === FILLER_TEAM_ID)
        .map((d) => ({ id: d.id, name: d.name, code: d.code, nationality: d.nationality, age: d.age, pace: d.pace, racecraft: d.racecraft, consistency: d.consistency, salary: d.salary })),
    },
  };
}

export function createGame(playerTeamId: string): GameState {
  const teams: Team[] = TEAM_SEEDS.map((t) => ({ ...t, points: 0, wins: 0, car: { ...t.car } }));
  const drivers: Driver[] = DRIVER_SEEDS.map((d) => ({ ...d, points: 0, wins: 0, podiums: 0, dnfs: 0, contractYears: d.teamId ? 1 + Math.floor(Math.random() * 3) : 0, careerWins: 0, careerPodiums: 0, titles: 0 }));
  const playerTeam = teams.find((t) => t.id === playerTeamId) ?? teams[0]!;
  const sponsorOffers = generateSponsorOffers(playerTeam, 1, [], 5);
  return {
    version: 4, season: 1, round: 0, playerTeamId,
    teams, drivers, juniors: seedJuniors(), activeSponsors: [], sponsorOffers,
    livery: { primary: playerTeam.color, secondary: "#1E222A", accent: "#F2F3F5" }, sponsorPlacements: {},
    customRaces: [], liveRace: null, calendar: buildCalendar([]), history: [], lastRace: null,
    finances: [{ label: "Orçamento inicial da temporada", amount: 0, round: 0, season: 1 }],
    champions: [], seasonReview: null, retiredGallery: [], weatherForecast: forecastForRace(1, buildCalendar([])[0]!),
    log: [
      `Temporada 1 começou — grid ampliado para 15 construtores e 30 carros, calendário com 30 GPs (incluindo as 500 Milhas de Indianápolis). Você assumiu a ${playerTeam.name}.`,
      `${sponsorOffers.length} empresas já procuraram a ${playerTeam.name} querendo patrocinar a equipe — veja as propostas na aba Patrocínios.`,
    ],
  };
}

export type CustomTeamConfig = {
  name: string; short: string; color: string; country: string;
  driverIds: [string, string]; principalId: string; engineerId: string;
  engineSupplierId: string; tireBrandId: string;
};

export function createCustomGame(cfg: CustomTeamConfig): GameState {
  const name = cfg.name.trim();
  const short = cfg.short.trim().toUpperCase();
  if (name.length < 3) throw new Error("Dê um nome com pelo menos 3 letras para a sua equipe.");
  if (short.length < 2 || short.length > 3) throw new Error("A sigla da equipe precisa ter 2 ou 3 letras.");
  if (!TEAM_COLORS.includes(cfg.color)) throw new Error("Escolha uma das cores oficiais da paleta.");
  if (!TEAM_COUNTRIES.includes(cfg.country)) throw new Error("Escolha o país da sede na lista.");
  if (cfg.driverIds[0] === cfg.driverIds[1]) throw new Error("Escolha dois pilotos diferentes.");

  const pool = DRIVER_SEEDS.filter((d) => d.teamId === null || d.teamId === FILLER_TEAM_ID);
  const chosen = cfg.driverIds.map((id) => pool.find((d) => d.id === id));
  if (chosen.some((d) => !d)) throw new Error("Um dos pilotos escolhidos não está disponível para uma equipe nova.");
  const principal = PRINCIPAL_POOL.find((p) => p.id === cfg.principalId);
  if (!principal) throw new Error("Chefe de equipe inválido.");
  const engineer = ENGINEER_POOL.find((e) => e.id === cfg.engineerId);
  if (!engineer) throw new Error("Engenheiro-chefe inválido.");
  const engine = ENGINE_SUPPLIERS.find((e) => e.id === cfg.engineSupplierId);
  if (!engine) throw new Error("Fabricante de motor inválida.");
  const tire = TIRE_BRANDS.find((t) => t.id === cfg.tireBrandId);
  if (!tire) throw new Error("Marca de pneus inválida.");

  const driverCost = chosen.reduce((s, d) => s + (d?.salary ?? 0), 0);
  const totalCost = Math.round((driverCost + principal.salary + engineer.salary + engine.fee) * 10) / 10;
  if (totalCost > CREATION_FUND) {
    throw new Error(`O pacote custa US$ ${totalCost.toFixed(1)} mi e passa do investimento de US$ ${CREATION_FUND} mi. Escolha opções mais baratas.`);
  }
  const budget = Math.round((CREATION_FUND - totalCost) * 10) / 10;

  const customTeam: Team = {
    id: "minha-equipe", name, short, color: cfg.color, country: cfg.country,
    budget, points: 0, wins: 0,
    car: { aero: 75, engine: engine.power, chassis: 75, reliability: 76 },
    facilities: 70,
    principalName: principal.name, principalRating: principal.rating,
    engineerName: engineer.name, engineerRating: engineer.rating,
    engineSupplier: engine.name,
    tireBrand: tire.name, tireGrip: tire.grip, tireDurability: tire.durability,
  };

  const teams: Team[] = [
    ...TEAM_SEEDS.filter((t) => t.id !== FILLER_TEAM_ID).map((t) => ({ ...t, points: 0, wins: 0, car: { ...t.car } })),
    customTeam,
  ];
  const drivers: Driver[] = DRIVER_SEEDS.map((d) => {
    const base = { ...d, points: 0, wins: 0, podiums: 0, dnfs: 0, contractYears: d.teamId ? 1 + Math.floor(Math.random() * 3) : 0, careerWins: 0, careerPodiums: 0, titles: 0 };
    if (cfg.driverIds.includes(d.id)) return { ...base, teamId: "minha-equipe", contractYears: 2 };
    if (d.teamId === FILLER_TEAM_ID) return { ...base, teamId: null, contractYears: 0 }; // equipe que cedeu a vaga libera os pilotos
    return base;
  });

  const sponsorOffers = generateSponsorOffers(customTeam, 1, [], 5);
  return {
    version: 4, season: 1, round: 0, playerTeamId: "minha-equipe",
    teams, drivers, juniors: seedJuniors(), activeSponsors: [], sponsorOffers,
    livery: { primary: cfg.color, secondary: "#1E222A", accent: "#F2F3F5" }, sponsorPlacements: {},
    customRaces: [], liveRace: null, calendar: buildCalendar([]), history: [], lastRace: null,
    finances: [
      { label: `Investimento inicial da equipe nova`, amount: 0, round: 0, season: 1 },
      { label: `Montagem da equipe (pilotos, comando e motor ${engine.name})`, amount: -totalCost, round: 0, season: 1 },
    ],
    champions: [], seasonReview: null, retiredGallery: [], weatherForecast: forecastForRace(1, buildCalendar([])[0]!),
    log: [
      `A ${name} entrou na Fórmula 1! Grid com 15 construtores e 30 carros.`,
      `Pilotos: ${chosen.map((d) => d?.name).join(" e ")}. Chefe: ${principal.name}. Engenheiro-chefe: ${engineer.name}. Motor ${engine.name}, pneus ${tire.name}. Caixa inicial: US$ ${budget.toFixed(1)} mi.`,
      `${sponsorOffers.length} empresas já procuraram a ${name} querendo patrocinar a equipe nova — veja as propostas na aba Patrocínios.`,
    ],
  };
}

// Preenche campos novos em carreiras salvas de versões anteriores.
export function ensureCurrent(state: GameState): GameState {
  if (!state.juniors) state.juniors = seedJuniors();
  if (!state.activeSponsors) state.activeSponsors = [];
  if (!state.sponsorOffers) {
    const playerTeam = state.teams.find((t) => t.id === state.playerTeamId) ?? state.teams[0];
    state.sponsorOffers = playerTeam ? generateSponsorOffers(playerTeam, state.season, state.activeSponsors.map((s) => s.company), 5) : [];
    if (state.sponsorOffers.length) {
      state.log.unshift(`${state.sponsorOffers.length} empresas procuraram a sua equipe querendo patrocinar — veja as propostas na aba Patrocínios.`);
    }
  }
  if (!state.customRaces) {
    state.customRaces = (state.calendar ?? [])
      .filter((r) => r.customId)
      .map((r) => ({ id: r.customId!, gp: r.gp, circuit: r.circuit, country: r.country, type: r.type, laps: r.laps, circuitLengthKm: null }));
  }
  if (!state.livery) {
    const playerTeam = state.teams.find((t) => t.id === state.playerTeamId) ?? state.teams[0];
    state.livery = { primary: playerTeam?.color ?? "#E10600", secondary: "#1E222A", accent: "#F2F3F5" };
  }
  if (!state.sponsorPlacements) state.sponsorPlacements = {};
  if (state.liveRace === undefined) state.liveRace = null;
  // Carreira longa: galeria de aposentados, resumo da virada e estatísticas
  // de carreira passam a existir também nas carreiras salvas antigas.
  if (!state.retiredGallery) state.retiredGallery = [];
  if (state.seasonReview === undefined) state.seasonReview = null;
  for (const d of state.drivers) {
    if (d.careerWins === undefined) d.careerWins = 0;
    if (d.careerPodiums === undefined) d.careerPodiums = 0;
    if (d.titles === undefined) d.titles = 0;
  }
  // Novatos antigos gerados sem nacionalidade ganham uma do sorteio de países
  for (const j of state.juniors ?? []) {
    if (!j.nationality || j.nationality === "—") {
      j.nationality = ROOKIE_POOLS[Math.floor(Math.random() * ROOKIE_POOLS.length)]?.nationality ?? "Brasil";
    }
  }
  // Cronometragem real: etapas salvas sem comprimento/velocidade do circuito
  // recebem os dados reais do calendário oficial.
  for (const r of state.calendar ?? []) {
    if (r.lengthKm === undefined) {
      const src = CALENDAR.find((c) => c.gp === r.gp);
      if (src) { r.lengthKm = src.lengthKm; r.avgSpeedKmh = src.avgSpeedKmh; }
    }
  }
  // Corrida ao vivo salva no formato antigo (sem tempos por volta) não tem como
  // ser convertida: ela é encerrada sem aplicar resultado, e o GP pode ser
  // iniciado de novo já com a cronometragem real.
  if (state.liveRace && state.liveRace.laps.length && !state.liveRace.laps[0]?.times) {
    state.liveRace = null;
    state.log.unshift("A corrida ao vivo em andamento foi encerrada pela atualização da cronometragem real — inicie o GP novamente para correr com tempos de volta e gaps reais, em milésimos.");
  }
  // Calendário 16 -> 30 GPs: mantém as etapas já no calendário (e o progresso da
  // temporada) e acrescenta as novas ao fim desta temporada; da próxima em
  // diante vale a ordem oficial de 30 etapas + GPs criados pelo usuário.
  const present = new Set((state.calendar ?? []).map((r) => r.gp));
  const missing = CALENDAR.filter((r) => !present.has(r.gp));
  if (missing.length) {
    const start = state.calendar.length;
    state.calendar = [...state.calendar, ...missing.map((r, i) => ({ ...r, round: start + i + 1 }))];
    state.log.unshift(`O calendário cresceu para ${state.calendar.length} etapas: entraram ${missing.length} GPs novos nesta temporada, incluindo as 500 Milhas de Indianápolis (200 voltas).`);
  }
  if (state.version < 2) {
    state.teams.forEach((t, i) => {
      const seed = TEAM_SEEDS.find((s) => s.id === t.id);
      const tire = TIRE_BRANDS[i % TIRE_BRANDS.length]!;
      t.principalName = seed?.principalName ?? "Chefe de equipe";
      t.principalRating = seed?.principalRating ?? 80;
      t.engineerName = seed?.engineerName ?? "Engenheiro-chefe";
      t.engineerRating = seed?.engineerRating ?? 80;
      t.engineSupplier = seed?.engineSupplier ?? "Genérica Motors";
      t.tireBrand = seed?.tireBrand ?? tire.name;
      t.tireGrip = seed?.tireGrip ?? tire.grip;
      t.tireDurability = seed?.tireDurability ?? tire.durability;
    });
  }
  // Previsão do tempo do próximo GP (chuva, safety car e bandeiras):
  // carreiras antigas ganham a previsão da próxima etapa automaticamente.
  {
    const next = state.calendar[state.round];
    if (!next) state.weatherForecast = null;
    else if (!state.weatherForecast || state.weatherForecast.season !== state.season || state.weatherForecast.round !== next.round || state.weatherForecast.gp !== next.gp) {
      state.weatherForecast = forecastForRace(state.season, next);
    }
  }
  state.version = 5;
  return state;
}

export function carOverall(car: CarStats, type: RaceDef["type"]): number {
  if (type === "downforce") return car.aero * 0.45 + car.chassis * 0.3 + car.engine * 0.25;
  if (type === "highspeed") return car.engine * 0.5 + car.aero * 0.25 + car.chassis * 0.25;
  if (type === "street") return car.chassis * 0.4 + car.aero * 0.35 + car.engine * 0.25;
  return (car.aero + car.engine + car.chassis) / 3;
}

function rand(min: number, max: number) { return min + Math.random() * (max - min); }

export function upgradeCost(current: number): number {
  // US$ mi para +2 pontos no atributo
  return Math.round((3 + Math.max(0, current - 70) * 0.45) * 10) / 10;
}

/* ----- Plano de chuva da corrida: a pista molha e seca volta a volta ----- */
type WeatherPlan = {
  wetness: number[]; // 0-100 por volta (índice lap-1)
  headline: string; summary: string;
  startWetness: number; peakWetness: number; rainLaps: number; wetShare: number; // 0-1
  qualiWetness: number; sprintWetness: number;
  rainOnsetLap: number | null; // primeira volta de chuva de verdade
};
function buildWeatherPlan(forecast: WeatherForecast, race: RaceDef): WeatherPlan {
  const total = race.laps;
  const rains = Math.random() * 100 < forecast.rainChance;
  const wetness = new Array<number>(total).fill(0);
  let headline = "☀️ Corrida seca";
  let summary = `Pista seca do início ao fim em ${race.circuit} — a previsão de ${forecast.rainChance}% de chuva não se confirmou.`;
  let qualiWetness = Math.max(0, forecast.rainChance - 55) * 0.5;
  if (!rains) {
    // Mesmo sem chover, previsão alta deixa a pista úmida no começo.
    const startDamp = forecast.rainChance >= 55 ? rand(14, 30) : forecast.rainChance >= 35 ? rand(4, 14) : 0;
    for (let i = 0; i < total; i++) wetness[i] = Math.max(0, startDamp * (1 - i / Math.max(6, total * 0.3)) + rand(-1.5, 1.5));
    if (startDamp >= 14) {
      headline = "🌦️ Largada em pista úmida, secando";
      summary = `A chuva passou antes da largada em ${race.circuit}: pista úmida no começo, secando rápido. Intermediário vira slick em poucas voltas.`;
      qualiWetness = startDamp + 12;
    }
  } else {
    const roll = Math.random();
    const heavyBias = forecast.rainChance >= 70 ? 0.3 : 0;
    const scenario = roll < 0.34 - heavyBias * 0.4 ? "shower"
      : roll < 0.55 ? "wet_start"
      : roll < 0.72 + heavyBias ? "full_wet"
      : "late_shower";
    const peak = scenario === "full_wet" ? rand(82, 100) : scenario === "late_shower" ? rand(52, 88) : rand(48, 84);
    const keys: [number, number][] = // [fração da corrida, umidade alvo]
      scenario === "shower"
        ? [[0, rand(0, 8)], [rand(0.22, 0.4), rand(4, 14)], [rand(0.42, 0.55), peak], [rand(0.62, 0.75), peak * rand(0.45, 0.7)], [1, rand(10, 30)]]
        : scenario === "wet_start"
          ? [[0, peak * rand(0.75, 0.95)], [rand(0.25, 0.4), peak * rand(0.4, 0.6)], [rand(0.55, 0.7), peak * rand(0.55, 0.85)], [1, rand(14, 38)]]
          : scenario === "full_wet"
            ? [[0, peak * rand(0.7, 0.9)], [rand(0.3, 0.45), peak], [rand(0.6, 0.75), peak * rand(0.72, 0.92)], [1, peak * rand(0.55, 0.8)]]
            : [[0, rand(0, 6)], [rand(0.6, 0.75), rand(2, 10)], [rand(0.82, 0.9), peak], [1, peak * rand(0.8, 1)]];
    for (let i = 0; i < total; i++) {
      const f = total <= 1 ? 0 : i / (total - 1);
      let v = keys[keys.length - 1]?.[1] ?? 0;
      for (let k = 0; k < keys.length - 1; k++) {
        const [f0, v0] = keys[k]!;
        const [f1, v1] = keys[k + 1]!;
        if (f >= f0 && f <= f1) { v = v0 + (v1 - v0) * ((f - f0) / Math.max(0.0001, f1 - f0)); break; }
      }
      wetness[i] = Math.max(0, Math.min(100, v + rand(-3.5, 3.5)));
    }
    qualiWetness = scenario === "wet_start" || scenario === "full_wet" ? (wetness[0] ?? 0) + rand(-8, 10) : rand(0, 22);
    headline = scenario === "full_wet" ? "⛈️ Corrida debaixo de chuva"
      : scenario === "wet_start" ? "🌧️ Largada molhada, pista secando"
      : scenario === "late_shower" ? "🌦️ Pancada no fim da corrida"
      : "🌦️ Chuva no meio da corrida";
    summary = scenario === "full_wet"
      ? `Choveu forte e sem parar em ${race.circuit}: intermediários e pneus de chuva extrema decidiram a corrida, com safety car e risco de bandeira vermelha.`
      : scenario === "wet_start"
        ? `Largada em pista molhada em ${race.circuit}, com a pista secando aos poucos — a troca de intermediário para slick na hora certa valeu posições.`
        : scenario === "late_shower"
          ? `Corrida seca até a pancada final em ${race.circuit}: quem trocou para intermediários na hora certa — ou aguentou de slick — levou vantagem.`
          : `Uma pancada no meio da prova molhou ${race.circuit} e virou a estratégia: parada para intermediários, safety car e relargadas embaralharam o pelotão.`;
    if (race.special) summary += " No oval de Indianápolis, chuva é sinônimo de bandeira vermelha: a prova para até a pista secar.";
  }
  const peakWetness = Math.max(0, ...wetness);
  const rainLaps = wetness.filter((w) => w >= 25).length;
  const wetShare = wetness.reduce((s, w) => s + w, 0) / Math.max(1, total) / 100;
  const onset = wetness.findIndex((w) => w >= 30);
  return {
    wetness, headline, summary,
    startWetness: wetness[0] ?? 0, peakWetness, rainLaps, wetShare,
    qualiWetness: Math.max(0, Math.min(100, qualiWetness)),
    sprintWetness: Math.max(0, Math.min(100, qualiWetness + rand(-14, 14))),
    rainOnsetLap: onset >= 0 ? onset + 1 : null,
  };
}
// Quanto o composto sofre (em % de tempo de volta) em cada nível de pista molhada.
function compoundPenaltyPct(compound: Compound, wetness: number): number {
  const w = wetness / 100;
  switch (compound) {
    case "soft": return w * w * 26 + w * 3 - 0.35;
    case "medium": return w * w * 25 + w * 3;
    case "hard": return w * w * 24 + w * 3 + 0.35;
    case "intermediate": return wetness < 16 ? (16 - wetness) * 0.16 : wetness > 72 ? (wetness - 72) * 0.22 : -0.2;
    case "wet": return wetness < 38 ? (38 - wetness) * 0.2 : wetness > 78 ? -0.3 : (78 - wetness) * 0.045;
  }
}
function idealCompoundCategory(wetness: number): "slick" | "intermediate" | "wet" {
  return wetness >= 72 ? "wet" : wetness >= 24 ? "intermediate" : "slick";
}
function compoundCategory(c: Compound): "slick" | "intermediate" | "wet" {
  return c === "intermediate" ? "intermediate" : c === "wet" ? "wet" : "slick";
}

// Calcula o fim de semana inteiro SEM aplicar nada ao campeonato:
// devolve o resultado final, os deltas (pontos, caixa, base) e a linha do
// tempo volta a volta usada pela corrida ao vivo. Aplicar é applyComputedRace.
export function computeRace(state: GameState, strategy: Strategy): ComputedRace {
  const race = state.calendar[state.round];
  if (!race) throw new Error("A temporada já terminou.");
  const playerTeam = state.teams.find((t) => t.id === state.playerTeamId);
  if (!playerTeam) throw new Error("Equipe do jogador não encontrada.");

  // Âncora da cronometragem real: tempo de volta de referência deste circuito
  // (comprimento real ÷ velocidade média real), tudo em segundos com milésimos.
  const baseLap = baseLapSeconds(race);
  const circuitKm = circuitKmOf(race);
  // Chuva, safety car e bandeiras: a previsão mostrada antes da largada é a
  // mesma que decide se chove — e quanto a pista molha, volta a volta.
  const forecast = state.weatherForecast && state.weatherForecast.season === state.season && state.weatherForecast.round === race.round && state.weatherForecast.gp === race.gp
    ? state.weatherForecast : forecastForRace(state.season, race);
  const weatherPlan = buildWeatherPlan(forecast, race);
  const r3 = (v: number) => Math.round(v * 1000) / 1000;

  const driverStats: ComputedRace["driverStats"] = {};
  const teamStats: ComputedRace["teamStats"] = {};
  const juniorStats: ComputedRace["juniorStats"] = {};
  const sponsorEarned: Record<string, number> = {};
  const addDriver = (id: string, points: number, wins = 0, podiums = 0, dnfs = 0) => {
    const cur = driverStats[id] ?? { points: 0, wins: 0, podiums: 0, dnfs: 0 };
    cur.points += points; cur.wins += wins; cur.podiums += podiums; cur.dnfs += dnfs;
    driverStats[id] = cur;
  };
  const addTeam = (id: string, points: number, wins = 0) => {
    const cur = teamStats[id] ?? { points: 0, wins: 0 };
    cur.points += points; cur.wins += wins;
    teamStats[id] = cur;
  };

  // --- Classificação ---
  type Perf = { driver: Driver; team: Team; quali: number; racePerf: number; dnf: boolean; dnfCause?: "accident" | "mechanical" };
  const perfs: Perf[] = [];
  for (const driver of state.drivers) {
    if (!driver.teamId) continue;
    const team = state.teams.find((t) => t.id === driver.teamId);
    if (!team) continue;
    const base = carOverall(team.car, race.type);
    const skill = driver.pace * 0.55 + driver.racecraft * 0.25 + driver.consistency * 0.2;
    // Classificação molhada premia quem pilota bem na chuva e embaralha o grid
    const qualiWet = weatherPlan.qualiWetness / 100;
    const quali = base * 0.62 + skill * 0.38 + (team.tireGrip - 86) * 0.05
      + ((driver.consistency - 85) * 0.05 + (driver.racecraft - 85) * 0.04) * qualiWet
      + rand(-2.6, 2.6) * (1 + qualiWet * 0.9);
    perfs.push({ driver, team, quali, racePerf: 0, dnf: false });
  }
  const grid = [...perfs].sort((a, b) => b.quali - a.quali);
  grid.forEach((p, i) => { (p as Perf & { gridPos: number }).gridPos = i + 1; });

  // --- Treinos livres (formato vigente) ---
  // Fim de semana normal: FP1, FP2 e FP3. Fim de semana Sprint: só o FP1,
  // depois vem a Sprint Qualifying (o restante do tempo é das sessões oficiais).
  const isSprint = !!race.sprint;
  const sessionNames: ("FP1" | "FP2" | "FP3")[] = isSprint ? ["FP1"] : ["FP1", "FP2", "FP3"];
  const practice: PracticeSession[] = sessionNames.map((session) => {
    const ranked = [...perfs]
      .map((p) => ({ p, score: p.quali + rand(-3.5, 3.5) }))
      .sort((a, b) => b.score - a.score);
    const posOf = new Map(ranked.map((r, i) => [r.p.driver.id, i + 1]));
    const topScore = ranked[0]?.score ?? 0;
    return {
      session,
      top: ranked.slice(0, 5).map((r, i) => ({
        pos: i + 1, driverId: r.p.driver.id, driverCode: r.p.driver.code, teamShort: r.p.team.short,
        time: r3(baseLap * (0.998 + weatherPlan.qualiWetness * 0.0016) + (topScore - r.score) * 0.14), // melhor volta da sessão (s); pista molhada = volta bem mais lenta
      })),
      player: perfs.filter((p) => p.team.id === state.playerTeamId).map((p) => ({ driverCode: p.driver.code, pos: posOf.get(p.driver.id) ?? 0 })),
    };
  });

  // --- Classificação (Q1/Q2/Q3) forma o grid do GP ---
  // Com 30 carros: Q1 elimina os 10 mais lentos, Q2 elimina mais 10, Q3 decide a pole entre os 10 melhores.
  const bestQuali = grid[0]?.quali ?? 0;
  const qualifying: QualiRow[] = grid.map((p, i) => ({
    pos: i + 1, driverId: p.driver.id, driverCode: p.driver.code, driverName: p.driver.name,
    teamId: p.team.id, teamShort: p.team.short,
    segment: i < 10 ? "Q3" : i < 20 ? "Q2" : "Q1",
    // Melhor volta da classificação (s): a pole fica ~2,8% abaixo do ritmo de corrida
    time: r3(baseLap * (0.972 + weatherPlan.qualiWetness * 0.0018) + (bestQuali - p.quali) * 0.14),
  }));

  // --- Sprint (etapas selecionadas): grid próprio da Sprint Qualifying,
  // corrida curta que NÃO define o grid do GP. Pontos para os 8 primeiros: 8-7-6-5-4-3-2-1.
  let sprint: { results: SprintRow[] } | null = null;
  if (isSprint) {
    const sprintOrder = [...perfs]
      .map((p) => {
        const sprintWet = weatherPlan.sprintWetness / 100;
        let perf = p.quali + rand(-3, 3) * (1 + sprintWet) + (p.driver.racecraft - 85) * 0.06
          + ((p.driver.consistency - 85) * 0.06) * sprintWet;
        if (p.team.id === state.playerTeamId && strategy.aggression === "aggressive") perf += 0.7;
        const dnf = Math.random() < 0.03 + sprintWet * 0.05;
        return { p, perf, dnf };
      })
      .sort((a, b) => Number(a.dnf) - Number(b.dnf) || b.perf - a.perf);
    const rows: SprintRow[] = sprintOrder.map((s, i) => ({
      pos: i + 1, driverId: s.p.driver.id, driverCode: s.p.driver.code, driverName: s.p.driver.name,
      teamId: s.p.team.id, teamShort: s.p.team.short,
      points: !s.dnf && i < 8 ? (SPRINT_POINTS[i] ?? 0) : 0, dnf: s.dnf,
    }));
    for (const r of rows) {
      if (r.points) { addDriver(r.driverId, r.points); addTeam(r.teamId, r.points); }
    }
    sprint = { results: rows };
  }

  // --- Corrida ---
  // Umidade média do primeiro stint: é ela que julga o pneu de largada.
  const firstStintWet = weatherPlan.wetness.slice(0, Math.max(4, Math.round(race.laps * 0.35)));
  const firstStintAvgWet = firstStintWet.reduce((a, b) => a + b, 0) / Math.max(1, firstStintWet.length);
  for (const p of perfs) {
    const gridPos = (p as Perf & { gridPos: number }).gridPos;
    let perf = p.quali + (31 - gridPos) * 0.09 + (p.driver.racecraft - 85) * 0.08 + rand(-3.4, 3.4) * (1 + weatherPlan.wetShare * 0.7);
    // Comando e pneus: chefe afiado executa melhor a corrida; engenheiro e borracha ajudam no ritmo
    perf += (p.team.principalRating - 85) * 0.03 + (p.team.engineerRating - 85) * 0.02 + (p.team.tireGrip - 86) * 0.03;
    // Chuva premia consistência e disputa — e o muro de estratégia afiado
    // (chefe + engenheiro) acerta a hora da troca para intermediários.
    perf += ((p.driver.consistency - 85) * 0.055 + (p.driver.racecraft - 85) * 0.045) * weatherPlan.wetShare * 1.6;
    perf += ((p.team.principalRating - 85) + (p.team.engineerRating - 85)) * 0.012 * weatherPlan.wetShare * 2;
    // Estratégia só afeta a equipe do jogador
    if (p.team.id === state.playerTeamId) {
      if (strategy.compound === "soft") perf += race.type === "street" || race.type === "downforce" ? 1.1 : 0.4;
      if (strategy.compound === "hard") perf += race.type === "highspeed" ? 0.9 : -0.3;
      if (strategy.compound === "medium") perf += 0.45;
      // Pneu de largada certo (ou errado) para a pista que realmente veio:
      // slick em pista molhada e chuva extrema em pista seca custam caro.
      perf -= compoundPenaltyPct(strategy.compound, firstStintAvgWet) * 0.34;
      if (compoundCategory(strategy.compound) === idealCompoundCategory(firstStintAvgWet) && firstStintAvgWet >= 24) perf += 0.9;
      if (strategy.stops === 2) perf += race.type === "highspeed" ? -0.5 : 0.7;
      if (strategy.stops === 1) perf += race.type === "street" ? 0.5 : 0;
      if (weatherPlan.rainLaps >= 6 && strategy.stops === 2) perf += 0.55; // janela extra para a troca de chuva
      if (strategy.aggression === "aggressive") perf += 1.2 - weatherPlan.wetShare * 0.7;
      if (strategy.aggression === "conservative") perf -= 0.7 - weatherPlan.wetShare * 0.45;
    } else {
      perf += rand(-0.8, 0.8); // IA varia estratégia
      perf += rand(-1, 1) * weatherPlan.wetShare; // IA também erra a hora da troca na chuva
    }
    p.racePerf = perf;
    // Quebra / acidente — engenheiro bom reduz quebras; pneu frágil aumenta
    // desgaste; pista molhada multiplica os acidentes (e chama safety car).
    const effReliability = p.team.car.reliability + (p.team.engineerRating - 85) * 0.2;
    let dnfChance = (100 - effReliability) * 0.0035 + (100 - p.driver.consistency) * 0.0012 + (86 - p.team.tireDurability) * 0.0006;
    dnfChance += weatherPlan.wetShare * 0.055 + (weatherPlan.peakWetness >= 80 ? 0.018 : 0);
    if (p.team.id === state.playerTeamId) {
      if (strategy.aggression === "aggressive") dnfChance += 0.035 + weatherPlan.wetShare * 0.045;
      if (strategy.aggression === "conservative") dnfChance -= 0.015 + weatherPlan.wetShare * 0.02;
      if (strategy.compound === "soft" && strategy.stops === 1) dnfChance += 0.02; // desgaste
      if (compoundCategory(strategy.compound) === "slick" && firstStintAvgWet >= 38) dnfChance += 0.05; // aquaplanagem
      if (compoundCategory(strategy.compound) !== "slick" && firstStintAvgWet < 12) dnfChance += 0.012; // pneu de chuva superaquece no seco
    }
    if (race.type === "street") dnfChance += 0.02 + weatherPlan.wetShare * 0.02;
    if (race.special) dnfChance += 0.015; // oval de Indianápolis: 200 voltas a 370 km/h cobram caro
    p.dnf = Math.random() < Math.max(0.005, dnfChance);
    if (p.dnf) {
      const accidentChance = 0.38 + weatherPlan.wetShare * 0.38 + (race.type === "street" ? 0.14 : 0) + (race.special ? 0.18 : 0);
      p.dnfCause = Math.random() < Math.min(0.9, accidentChance) ? "accident" : "mechanical";
    }
  }

  const finishers = perfs.filter((p) => !p.dnf).sort((a, b) => b.racePerf - a.racePerf);
  const dnfList = perfs.filter((p) => p.dnf).sort((a, b) => b.racePerf - a.racePerf);
  const ordered = [...finishers, ...dnfList];

  const results: RaceResultRow[] = ordered.map((p, i) => {
    const pos = i + 1;
    // Pontuação vigente do GP: 25-18-15-12-10-8-6-4-2-1 para os 10 primeiros.
    // A volta mais rápida é registrada, mas NÃO vale ponto desde 2025.
    // fastestLap, gap e totalTime são preenchidos depois, a partir da
    // cronometragem real da linha do tempo (a menor volta de fato registrada).
    const pts = !p.dnf && pos <= 10 ? (POINTS_TABLE[pos - 1] ?? 0) : 0;
    return {
      pos, driverId: p.driver.id, driverCode: p.driver.code, driverName: p.driver.name,
      teamId: p.team.id, teamShort: p.team.short, points: pts, dnf: p.dnf,
      fastestLap: false, grid: (p as Perf & { gridPos: number }).gridPos,
      gain: (p as Perf & { gridPos: number }).gridPos - pos,
      gap: null, totalTime: null,
    };
  });

  // Pontos do GP viram deltas (aplicados só ao encerrar a corrida)
  for (const r of results) {
    addDriver(r.driverId, r.points, !r.dnf && r.pos === 1 ? 1 : 0, !r.dnf && r.pos <= 3 ? 1 : 0, r.dnf ? 1 : 0);
    addTeam(r.teamId, r.points, !r.dnf && r.pos === 1 ? 1 : 0);
  }

  // Finanças do jogador (viram deltas: caixa e lançamentos aplicados no fim)
  const playerResults = results.filter((r) => r.teamId === state.playerTeamId);
  const racePoints = playerResults.reduce((s, r) => s + r.points, 0);
  let income = 1.2 + racePoints * 0.55;
  const best = playerResults.filter((r) => !r.dnf).sort((a, b) => a.pos - b.pos)[0];
  if (best && best.pos === 1) income += 4;
  else if (best && best.pos <= 3) income += 2;
  income = Math.round(income * 10) / 10;
  let budgetDelta = income;
  const prizeEntry: FinanceEntry = { label: `Prêmios do GP — ${race.gp}`, amount: income, round: race.round, season: state.season };
  // Etapa especial (500 Milhas de Indianápolis): bolsa de prêmios bem maior
  let specialBonus = 0;
  let specialEntry: FinanceEntry | null = null;
  if (race.special) {
    specialBonus = 2.5 + racePoints * 0.3 + (best && best.pos === 1 ? 4 : best && best.pos <= 3 ? 2 : 0);
    specialBonus = Math.round(specialBonus * 10) / 10;
    budgetDelta += specialBonus;
    specialEntry = { label: `Prêmio especial — 500 Milhas de Indianápolis`, amount: specialBonus, round: race.round, season: state.season };
  }
  // Patrocínios: o valor anual é pago em parcelas iguais a cada GP,
  // com bônus de exposição por vitória/pódio da equipe.
  let sponsorIncome = 0;
  let sponsorEntry: FinanceEntry | null = null;
  const active = state.activeSponsors ?? [];
  if (active.length) {
    const annualTotal = active.reduce((s, x) => s + x.annualValue, 0);
    let per = annualTotal / Math.max(1, state.calendar.length);
    if (best && best.pos === 1) per += 1;
    else if (best && best.pos <= 3) per += 0.5;
    sponsorIncome = Math.round(per * 10) / 10;
    budgetDelta += sponsorIncome;
    for (const sp of active) {
      sponsorEarned[sp.id] = annualTotal > 0 ? Math.round(sponsorIncome * (sp.annualValue / annualTotal) * 10) / 10 : 0;
    }
    sponsorEntry = { label: `Patrocínios — ${race.gp}`, amount: sponsorIncome, round: race.round, season: state.season };
  }
  // Custos operacionais por corrida (só jogador)
  const opCost = Math.round((2.1 + playerTeam.facilities * 0.01) * 10) / 10;
  budgetDelta -= opCost;
  budgetDelta = Math.round(budgetDelta * 10) / 10;
  const opEntry: FinanceEntry = { label: `Custos operacionais — ${race.gp}`, amount: -opCost, round: race.round, season: state.season };
  const financeEntries: FinanceEntry[] = [opEntry, ...(sponsorEntry ? [sponsorEntry] : []), ...(specialEntry ? [specialEntry] : []), prizeEntry];

  // Categorias de base: a cada GP da F1, F2 e F3 disputam uma etapa (deltas)
  for (const series of ["F2", "F3"] as const) {
    const field = state.juniors.filter((j) => j.series === series);
    const ranked = field
      .map((j) => ({ j, score: j.talent + (j.academy ? 0.8 : 0) + rand(-9, 9) }))
      .sort((a, b) => b.score - a.score);
    ranked.forEach((r, i) => {
      const cur = juniorStats[r.j.id] ?? { points: 0, wins: 0 };
      cur.points += POINTS_TABLE[i] ?? 0;
      if (i === 0) cur.wins += 1;
      juniorStats[r.j.id] = cur;
    });
  }

  const winner = results[0];
  const sprintPlayerPts = sprint ? sprint.results.filter((r) => r.teamId === state.playerTeamId).reduce((s, r) => s + r.points, 0) : 0;
  const stratText = `Sua estratégia: pneus ${COMPOUND_LABEL[strategy.compound]}, ${strategy.stops} parada(s), ritmo ${strategy.aggression === "aggressive" ? "agressivo" : strategy.aggression === "conservative" ? "conservador" : "equilibrado"}. Renda do GP: US$ ${income.toFixed(1)} mi.${specialBonus ? ` Prêmio especial de Indianápolis: +US$ ${specialBonus.toFixed(1)} mi.` : ""}${sponsorIncome ? ` Patrocínios: +US$ ${sponsorIncome.toFixed(1)} mi.` : ""}${sprint ? ` Sprint: sua equipe somou ${sprintPlayerPts} pts.` : ""}`;

  const record: RaceRecord = {
    season: state.season, round: race.round, gp: race.gp, circuit: race.circuit,
    winnerCode: winner?.driverCode ?? "—",
    playerBestPos: best ? best.pos : null,
    results, strategyNote: stratText,
    practice, qualifying, sprint, sprintWeekend: isSprint, special: !!race.special,
  };
  let logLine = `${race.gp}: vitória de ${winner?.driverName ?? "—"} (${winner?.teamShort ?? ""}). Sua melhor posição: ${best ? `P${best.pos}` : "abandono duplo"}.`;

  /* ---------- Linha do tempo volta a volta (corrida ao vivo, cronometragem real) ---------- */
  // Cada carro tem um ritmo em segundos derivado do tempo de volta real do
  // circuito; os tempos acumulados, os gaps e a volta mais rápida saem dessa
  // cronometragem — nada é sorteado à parte.
  const totalLaps = race.laps;
  const bestPerf = finishers.length ? Math.max(...finishers.map((f) => f.racePerf)) : 0;
  type Live = {
    p: (typeof perfs)[number]; pace: number; cum: number; lastLap: number;
    pitLaps: number[]; dnfLap: number | null;
    startCompound: Compound; compoundChanges: { lap: number; compound: Compound; reason: string }[];
  };
  const aiStartCompound = (): Compound => {
    const w = weatherPlan.startWetness;
    if (w >= 72) return Math.random() < 0.65 ? "wet" : "intermediate";
    if (w >= 24) return Math.random() < 0.85 ? "intermediate" : "wet";
    if (forecast.rainChance >= 55 && Math.random() < 0.3) return "intermediate"; // aposta da IA na chuva
    const roll = Math.random();
    return roll < 0.38 ? "soft" : roll < 0.78 ? "medium" : "hard";
  };
  const liveBy: Live[] = perfs.map((p) => {
    const isPlayer = p.team.id === state.playerTeamId;
    let pitLaps: number[] = [];
    if (!p.dnf) {
      if (isPlayer) {
        pitLaps = strategy.stops === 2
          ? [Math.round(totalLaps * 0.3), Math.round(totalLaps * 0.62)]
          : [Math.round(totalLaps * rand(0.38, 0.48))];
      } else {
        const roll = Math.random();
        pitLaps = roll < 0.3
          ? [Math.round(totalLaps * rand(0.28, 0.4)), Math.round(totalLaps * rand(0.58, 0.7))]
          : [Math.round(totalLaps * rand(0.35, 0.58))];
      }
      pitLaps = pitLaps.filter((l) => l >= 2 && l <= totalLaps - 1);
    }
    return {
      p, cum: 0, lastLap: 0, pitLaps,
      // Cada ponto de performance ≈ 0,14 s por volta: o melhor carro do grid
      // abre ~2 s/volta dos últimos, como numa corrida de verdade.
      pace: baseLap + (bestPerf - p.racePerf) * 0.14 + rand(-0.25, 0.25),
      dnfLap: p.dnf ? Math.max(3, Math.min(totalLaps - 2, Math.round(rand(0.1, 0.85) * totalLaps))) : null,
      startCompound: isPlayer ? strategy.compound : aiStartCompound(),
      compoundChanges: [],
    };
  });
  const compoundAt = (l: Live, lap: number): Compound => {
    let c = l.startCompound;
    for (const ch of l.compoundChanges) if (lap >= ch.lap) c = ch.compound;
    return c;
  };

  /* ----- Bandeiras e neutralizações -----
     Acidente chama safety car / VSC / amarela dupla; quebra, amarela ou VSC;
     chuva forte demais, safety car e até bandeira vermelha. Rodadas sem
     abandono também têm incidentes menores (rodada na pista = amarela). */
  const flagByLap: FlagState[] = new Array<FlagState>(totalLaps).fill("green");
  const flagRank: Record<FlagState, number> = { green: 0, chequered: 0, yellow: 1, double_yellow: 2, virtual_safety_car: 3, safety_car: 4, red: 5 };
  let plannedEvents: LiveEvent[] = [];
  const spinLoss = new Map<string, number>(); // `${driverId}-${lap}` -> segundos perdidos rodando
  let neutralized = 0;
  const addPeriod = (startLap: number, duration: number, flag: FlagState) => {
    if (flag === "red" && startLap >= totalLaps - 1) flag = "safety_car"; // não interrompe a última volta
    for (let l = Math.max(1, startLap); l <= Math.min(totalLaps, startLap + duration - 1); l++) {
      if (flagRank[flag] > flagRank[flagByLap[l - 1] ?? "green"]) {
        if ((flagByLap[l - 1] ?? "green") === "green") neutralized++;
        flagByLap[l - 1] = flag;
      }
    }
  };
  // Chuva forte: safety car; chuva extrema (ou qualquer chuva no oval): vermelha
  {
    let heavyStart: number | null = null;
    let redUsed = 0;
    for (let lap = 1; lap <= totalLaps; lap++) {
      const w = weatherPlan.wetness[lap - 1] ?? 0;
      const extreme = race.special ? w >= 52 : w >= 91;
      const heavy = w >= 84;
      const escalate = extreme && (race.special ? w >= 62 : w >= 94) && redUsed === 0 && heavyStart !== null && lap - heavyStart >= 5;
      if ((extreme || heavy) && (heavyStart === null || escalate) && lap > 1 && lap < totalLaps - 2) {
        heavyStart = lap;
        if (extreme && redUsed < 2 && (escalate || Math.random() < 0.75)) {
          redUsed++;
          addPeriod(lap, 2, "red");
          addPeriod(lap + 2, 2, "safety_car"); // relargada atrás do safety car
          plannedEvents.push({ lap, kind: "flag", text: race.special
            ? `🔴 BANDEIRA VERMELHA na volta ${lap}! Chuva no oval de Indianápolis — a prova é interrompida até a pista secar.`
            : `🔴 BANDEIRA VERMELHA na volta ${lap}! A chuva ficou forte demais e a direção de prova interrompe a corrida.` });
        } else {
          addPeriod(lap, 3, "safety_car");
          plannedEvents.push({ lap, kind: "safety", text: `🟠 SAFETY CAR na volta ${lap}! Chuva forte demais para correr em ritmo de corrida — o pelotão se reagrupa.` });
        }
      }
      if (w < 62) heavyStart = null;
    }
  }
  // Abandonos e incidentes menores
  for (const l of liveBy) {
    if (l.dnfLap === null) continue;
    const lap = l.dnfLap;
    if (l.p.dnfCause === "accident") {
      const roll = Math.random();
      if (lap >= totalLaps - 2) addPeriod(lap, totalLaps - lap + 1, "double_yellow");
      else if (roll < 0.4) { addPeriod(lap, 3 + Math.floor(rand(0, 3)), "safety_car"); plannedEvents.push({ lap, kind: "safety", text: `🟠 SAFETY CAR na volta ${lap}! Acidente de ${l.p.driver.code} (${l.p.team.short}) — o pelotão inteiro se reagrupa atrás do carro de segurança.` }); }
      else if (roll < 0.72) { addPeriod(lap, 2 + Math.floor(rand(0, 2)), "virtual_safety_car"); plannedEvents.push({ lap, kind: "safety", text: `🟠 Safety car virtual (VSC) na volta ${lap} após o acidente de ${l.p.driver.code} (${l.p.team.short}) — todos reduzem ao ritmo de delta, gaps preservados.` }); }
      else { addPeriod(lap, 2, "double_yellow"); plannedEvents.push({ lap, kind: "flag", text: `🟡🟡 Bandeira amarela dupla na volta ${lap}: acidente de ${l.p.driver.code} (${l.p.team.short}), fiscais na pista — proibido ultrapassar no trecho.` }); }
    } else {
      const roll = Math.random();
      if (roll < 0.16) { addPeriod(lap, 2, "virtual_safety_car"); plannedEvents.push({ lap, kind: "safety", text: `🟠 Safety car virtual (VSC) na volta ${lap} para retirar o carro de ${l.p.driver.code} (${l.p.team.short}), parado na pista.` }); }
      else if (roll < 0.44) { addPeriod(lap, 1, "yellow"); plannedEvents.push({ lap, kind: "flag", text: `🟡 Bandeira amarela na volta ${lap}: carro de ${l.p.driver.code} (${l.p.team.short}) parado em local perigoso.` }); }
    }
  }
  {
    const minorCount = neutralized > totalLaps * 0.3 ? 0 : Math.random() < 0.6 ? 1 + (Math.random() < 0.35 ? 1 : 0) : 0;
    const candidates = liveBy.filter((l) => l.dnfLap === null);
    for (let i = 0; i < minorCount && candidates.length; i++) {
      const l = candidates[Math.floor(Math.random() * candidates.length)]!;
      const lap = Math.max(3, Math.min(totalLaps - 3, Math.round(rand(0.12, 0.88) * totalLaps)));
      if ((flagByLap[lap - 1] ?? "green") !== "green") continue;
      spinLoss.set(`${l.p.driver.id}-${lap}`, rand(7, 18));
      if (Math.random() < 0.4) {
        addPeriod(lap, 2, "virtual_safety_car");
        plannedEvents.push({ lap, kind: "safety", text: `🟠 Safety car virtual (VSC) na volta ${lap}: ${l.p.driver.code} (${l.p.team.short}) rodou e ficou atravessado${weatherPlan.wetness[lap - 1]! >= 30 ? " na pista molhada" : ""}.` });
      } else {
        addPeriod(lap, 1, "yellow");
        plannedEvents.push({ lap, kind: "flag", text: `🟡 Bandeira amarela na volta ${lap}: ${l.p.driver.code} (${l.p.team.short}) rodou${weatherPlan.wetness[lap - 1]! >= 30 ? " na pista molhada" : ""} e perdeu tempo, mas segue na corrida.` });
      }
    }
  }
  // Aviso de bandeira que foi engolido por uma neutralização maior não vai ao ar
  plannedEvents = plannedEvents.filter((e) => {
    const actual = flagByLap[e.lap - 1] ?? "green";
    if (e.text.includes("BANDEIRA VERMELHA")) return actual === "red";
    if (e.text.includes("SAFETY CAR na volta")) return actual === "safety_car";
    if (e.text.includes("Safety car virtual")) return actual === "virtual_safety_car" || actual === "safety_car" || actual === "red" ? actual === "virtual_safety_car" : true;
    if (e.text.includes("amarela dupla")) return actual === "double_yellow";
    if (e.text.includes("Bandeira amarela na volta")) return actual === "yellow";
    return true;
  });
  // Bandeira verde de relargada ao fim de cada neutralização
  for (let lap = 2; lap <= totalLaps; lap++) {
    const prev = flagByLap[lap - 2] ?? "green";
    const now = flagByLap[lap - 1] ?? "green";
    if (now === "green" && (prev === "safety_car" || prev === "red")) {
      plannedEvents.push({ lap, kind: "flag", text: `🟢 Bandeira verde na volta ${lap}! ${prev === "red" ? "Relargada após a bandeira vermelha" : "O safety car recolhe e a corrida recomeça"} — pelotão junto, hora de atacar.` });
    } else if (now === "green" && prev === "virtual_safety_car") {
      plannedEvents.push({ lap, kind: "flag", text: `🟢 Bandeira verde na volta ${lap}: fim do safety car virtual, ritmo de corrida liberado.` });
    } else if (now === "green" && (prev === "yellow" || prev === "double_yellow")) {
      plannedEvents.push({ lap, kind: "flag", text: `🟢 Bandeira verde na volta ${lap}: pista limpa, ultrapassagens liberadas.` });
    }
  }
  // Avisos de chuva: chegada, intensificação e pista secando
  {
    let announced = weatherPlan.startWetness >= 30;
    if (announced) plannedEvents.push({ lap: 1, kind: "weather", text: `🌧️ Largada em pista ${weatherPlan.startWetness >= 72 ? "debaixo de chuva forte" : "molhada"} em ${race.circuit} — pneu certo na largada vale ouro.` });
    for (let lap = 2; lap <= totalLaps; lap++) {
      const w = weatherPlan.wetness[lap - 1] ?? 0;
      const before = weatherPlan.wetness[lap - 2] ?? 0;
      if (!announced && w >= 30 && before < 30) {
        announced = true;
        plannedEvents.push({ lap, kind: "weather", text: `🌧️ A chuva chegou a ${race.circuit} na volta ${lap}! A pista está molhando rápido — boxes em alerta para os intermediários.` });
      } else if (announced && w >= 74 && before < 74) {
        plannedEvents.push({ lap, kind: "weather", text: `⛈️ A chuva apertou na volta ${lap}: pista encharcada, spray para todo lado e risco de aquaplanagem.` });
      } else if (announced && w < 20 && before >= 30) {
        plannedEvents.push({ lap, kind: "weather", text: `🌤️ A pista está secando na volta ${lap} — quem trocar para slicks na hora certa ganha a corrida.` });
        announced = false;
      }
    }
  }

  /* ----- Paradas por chuva e oportunistas sob safety car ----- */
  {
    // Voltas em que o pneu ideal muda de categoria e fica assim por um tempo
    const transitions: { lap: number; category: "slick" | "intermediate" | "wet" }[] = [];
    let currentCat = idealCompoundCategory(weatherPlan.startWetness);
    for (let lap = 2; lap <= totalLaps - 2; lap++) {
      const cat = idealCompoundCategory(weatherPlan.wetness[lap - 1] ?? 0);
      const stays = [1, 2, 3].every((k) => idealCompoundCategory(weatherPlan.wetness[Math.min(totalLaps, lap + k) - 1] ?? 0) === cat);
      if (cat !== currentCat && stays) { transitions.push({ lap, category: cat }); currentCat = cat; }
    }
    for (const l of liveBy) {
      if (l.dnfLap !== null) continue;
      const isPlayer = l.p.team.id === state.playerTeamId;
      // Reação do muro: chefe/engenheiro bons chamam o carro na hora certa
      const reaction = Math.max(0, Math.round((92 - (l.p.team.principalRating + l.p.team.engineerRating) / 2) / 7 + rand(-0.6, 1.4)));
      for (const tr of transitions) {
        if (compoundCategory(compoundAt(l, tr.lap)) === tr.category) continue;
        const gamble = !isPlayer && Math.random() < 0.16; // IA às vezes aposta em ficar fora
        const pitLap = tr.lap + reaction + (gamble ? 3 : 0) + (isPlayer ? 0 : Math.floor(rand(0, 2)));
        if (pitLap > totalLaps - 2) continue; // fim de corrida: aguenta com o pneu que tem
        const compound: Compound = tr.category === "slick"
          ? (Math.random() < 0.55 ? "soft" : "medium")
          : tr.category;
        l.compoundChanges.push({ lap: pitLap, compound, reason: tr.category === "slick" ? "pista secando" : tr.category === "wet" ? "chuva forte" : "chuva" });
        if (!l.pitLaps.includes(pitLap)) l.pitLaps.push(pitLap);
        // Parada programada colada na de chuva é absorvida por ela
        l.pitLaps = l.pitLaps.filter((x) => x === pitLap || Math.abs(x - pitLap) > 4);
      }
      // Parada oportunista sob safety car: pit lane "barato", todo mundo aproveita
      for (let i = 0; i < l.pitLaps.length; i++) {
        const planned = l.pitLaps[i]!;
        for (let lap = Math.max(2, planned - 7); lap < planned; lap++) {
          if (flagByLap[lap - 1] === "safety_car" && Math.random() < 0.75) { l.pitLaps[i] = lap; break; }
        }
      }
      l.pitLaps = [...new Set(l.pitLaps)].sort((a, b) => a - b);
      // Parada programada de slick troca o composto (macio -> médio -> duro…)
      for (const pitLap of l.pitLaps) {
        if (l.compoundChanges.some((c) => c.lap === pitLap)) continue;
        const cur = compoundAt(l, pitLap);
        if (compoundCategory(cur) !== "slick") continue;
        const next: Compound = cur === "soft" ? "medium" : cur === "medium" ? (Math.random() < 0.6 ? "hard" : "soft") : "medium";
        l.compoundChanges.push({ lap: pitLap, compound: next, reason: "parada programada" });
      }
      l.compoundChanges.sort((a, b) => a.lap - b.lap);
    }
  }
  const fmtTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const rest = sec - m * 60;
    return `${m}:${rest.toFixed(3).padStart(6, "0")}`;
  };
  const laps: LiveLap[] = [];
  const events: LiveEvent[] = [];
  const pole = grid[0];
  events.push({ lap: 1, kind: "start", text: `🟢 Largada em ${race.circuit}! ${pole?.driver.name ?? ""} sai na pole, grid com ${perfs.length} carros para ${totalLaps} voltas. ${CONDITION_LABEL[conditionOfWetness(weatherPlan.startWetness)]} • previsão de chuva: ${forecast.rainChance}%.` });
  let prevOrder: string[] = grid.map((p) => p.driver.id);
  const prevLapsDown = new Map<string, number>(); // voltas atrás do líder na volta anterior (p/ detectar o momento em que o carro vira retardatário)
  const finalTotals = new Map<string, number>(); // tempo total oficial de cada finalista (s)
  for (let lap = 1; lap <= totalLaps; lap++) {
    const wetness = weatherPlan.wetness[lap - 1] ?? 0;
    const flag: FlagState = lap === totalLaps && (flagByLap[lap - 1] ?? "green") === "green" ? "chequered" : (flagByLap[lap - 1] ?? "green");
    const prevFlag: FlagState = lap > 1 ? (flagByLap[lap - 2] ?? "green") : "green";
    const restartLap = flag === "green" && (prevFlag === "safety_car" || prevFlag === "red");
    const prevCumById = new Map(liveBy.map((l) => [l.p.driver.id, l.cum]));
    for (const l of liveBy) {
      if (l.dnfLap !== null && lap > l.dnfLap) continue;
      if (flag === "red") {
        // Bandeira vermelha: corrida interrompida, carros no pit lane.
        // O relógio da prova anda (tempo total inclui a suspensão), mas
        // ninguém completa volta — a torre mostra "—" na última volta.
        if (prevFlag !== "red") l.cum += rand(420, 780); // 7-13 min de suspensão
        l.lastLap = 0;
        continue;
      }
      // O combustível queimando deixa o carro mais leve: a volta fica ~2,4%
      // mais rápida do começo ao fim da prova. A volta 1, de largada parada,
      // é bem mais lenta que o ritmo de cruzeiro. Na chuva, o composto certo
      // (ou errado) muda o tempo de volta de verdade, e a consistência do
      // piloto segura o carro nas poças.
      const compound = compoundAt(l, lap);
      const wetNoise = 1 + (wetness / 100) * Math.max(0.2, (96 - l.p.driver.consistency) / 12);
      let t = l.pace * (1.012 - 0.024 * (lap / totalLaps)) * (1 + compoundPenaltyPct(compound, wetness) / 100)
        + rand(-0.35, 0.35) * wetNoise;
      if (lap === 1) t = t * (weatherPlan.startWetness >= 38 ? 1.42 : 1.3) + rand(0, 1.5);
      if (restartLap) t *= 1.05; // volta de relargada: pneus frios, pelotão junto
      if (flag === "safety_car") t = baseLap * rand(1.42, 1.5) * (1 + wetness / 100 * 0.12);
      else if (flag === "virtual_safety_car") t = l.pace * 1.36 * (1 + compoundPenaltyPct(compound, wetness) / 200);
      else if (flag === "double_yellow") t *= 1.09;
      else if (flag === "yellow") t *= 1.045;
      const spin = spinLoss.get(`${l.p.driver.id}-${lap}`);
      if (spin) t += spin;
      if (l.pitLaps.includes(lap)) {
        // Parada sob safety car/VSC custa bem menos: o pelotão está lento
        t += flag === "safety_car" ? 11 + rand(0, 2.5) : flag === "virtual_safety_car" ? 15 + rand(0, 3) : 22 + rand(0, 3);
      }
      l.lastLap = t;
      l.cum += t;
    }
    if (flag === "safety_car") {
      // Atrás do safety car o pelotão se reagrupa: os gaps encolhem para
      // uma fila compacta (quem parou nos boxes perde menos posição).
      const queue = liveBy.filter((l) => l.dnfLap === null || lap <= l.dnfLap).sort((a, b) => a.cum - b.cum);
      const leaderCum = queue[0]?.cum ?? 0;
      queue.forEach((l, i) => {
        l.cum = leaderCum + (l.cum - leaderCum) * 0.16 + i * rand(0.5, 0.95);
        l.lastLap = Math.max(baseLap * 0.9, l.cum - (prevCumById.get(l.p.driver.id) ?? l.cum - baseLap));
      });
    }
    const activeNow = liveBy.filter((l) => l.dnfLap === null || lap <= l.dnfLap).sort((a, b) => a.cum - b.cum);
    let order = activeNow.map((l) => l.p.driver.id);
    let times = activeNow.map((l) => r3(l.cum));
    let lapTimes = activeNow.map((l) => r3(l.lastLap));
    let compounds = activeNow.map((l) => compoundAt(l, lap));
    if (lap === totalLaps) {
      // A volta final reflete exatamente o resultado oficial da corrida: o
      // vencedor fecha com o próprio tempo acumulado na cronometragem e os
      // demais recebem gaps reais, em milésimos, a partir dele.
      const fin = results.filter((r) => !r.dnf);
      const prevSnap = laps[laps.length - 1];
      const prevCum = new Map<string, number>();
      prevSnap?.order.forEach((id, i) => prevCum.set(id, prevSnap.times[i] ?? 0));
      order = fin.map((r) => r.driverId);
      times = [];
      lapTimes = [];
      compounds = fin.map((r) => {
        const l = liveBy.find((x) => x.p.driver.id === r.driverId);
        return l ? compoundAt(l, lap) : "medium" as Compound;
      });
      let total = liveBy.find((l) => l.p.driver.id === fin[0]?.driverId)?.cum ?? baseLap * totalLaps;
      const winnerCum = total;
      fin.forEach((r, i) => {
        if (i > 0) {
          const prev = fin[i - 1]!;
          const prevPerf = perfs.find((x) => x.driver.id === prev.driverId)?.racePerf ?? 0;
          const curPerf = perfs.find((x) => x.driver.id === r.driverId)?.racePerf ?? 0;
          // Chegada atrás do safety car = fila compacta; na chuva, gaps maiores
          const gapScale = flag === "safety_car" ? 0.22 : 1 + (wetness / 100) * 0.7;
          total += Math.max(flag === "safety_car" ? 0.35 : 0.4, ((prevPerf - curPerf) * 3 + rand(0.3, 2.2)) * gapScale);
          // Quem tomou volta(s) durante a corrida termina com pelo menos esse
          // atraso oficial: a classificação mostra "+N volta(s)" para os
          // mesmos carros que a torre exibiu como retardatários.
          const minGap = (prevLapsDown.get(r.driverId) ?? 0) * baseLap;
          if (minGap > 0) total = Math.max(total, winnerCum + minGap + 0.4);
        }
        const t3 = r3(total);
        times.push(t3);
        finalTotals.set(r.driverId, t3);
        const natural = total - (prevCum.get(r.driverId) ?? total - baseLap);
        lapTimes.push(r3(Math.min(baseLap * 1.6, Math.max(baseLap * 0.72, natural))));
      });
    }
    const leadTime = times[0] ?? 0;
    const gaps = times.map((t) => r3(t - leadTime));
    // Retardatários: quando o atraso para o líder passa de uma volta inteira
    // (tempo de volta de referência do circuito), o líder já alcançou e
    // ultrapassou esse carro na pista — ele está uma volta atrás, e a torre
    // passa a mostrar "+N volta(s)" em vez de segundos, como na F1 real.
    // É monotônico: quem tomou uma volta não "destoma" (sem safety car, um
    // retardatário não recupera a volta), então o atraso em voltas nunca
    // diminui — isso também evita o aviso de bandeira azul repetido quando o
    // gap em segundos oscila em volta do limite de uma volta.
    // Sob safety car, os retardatários recebem a volta de volta (wave-around)
    // antes da relargada — é a única forma de "destomar" uma volta.
    const unlapNow = flag === "safety_car" && (flagByLap[lap] ?? "green") === "green" && lap < totalLaps;
    const hadLapped = [...prevLapsDown.values()].some((v) => v > 0);
    if (unlapNow && hadLapped) for (const k of prevLapsDown.keys()) prevLapsDown.set(k, 0);
    const lapsDown = gaps.map((g, i) => Math.max(prevLapsDown.get(order[i] ?? "") ?? 0, Math.floor(g / baseLap)));
    const pitStops = liveBy
      .filter((l) => l.pitLaps.includes(lap) && (l.dnfLap === null || lap <= l.dnfLap))
      .map((l) => l.p.driver.id);
    laps.push({
      lap, order, gaps, times, lapTimes, lapsDown, compounds, pitStops,
      weather: conditionOfWetness(wetness), wetness: Math.round(wetness), flag,
    });
    // Eventos da volta
    const lapEvents: LiveEvent[] = plannedEvents.filter((e) => e.lap === lap);
    if (unlapNow && hadLapped) {
      lapEvents.push({ lap, kind: "safety", text: `🔵 Os retardatários recuperam a volta atrás do safety car na volta ${lap} e voltam para a mesma volta do líder.` });
    }
    const otherPitCodes: string[] = [];
    let highlightedPitStops = 0;
    for (const l of liveBy) {
      if (l.dnfLap === lap) {
        lapEvents.push({ lap, kind: "dnf", text: l.p.dnfCause === "accident"
          ? `💥 ${l.p.driver.name} (${l.p.team.short}) bate${wetness >= 30 ? " na pista molhada" : ""} e abandona na volta ${lap}!`
          : `🔥 ${l.p.driver.name} (${l.p.team.short}) abandona na volta ${lap} com problema no carro.` });
      }
      if (l.pitLaps.includes(lap)) {
        if (l.p.team.id === state.playerTeamId || order.indexOf(l.p.driver.id) < 5) {
          highlightedPitStops++;
          const change = l.compoundChanges.find((c) => c.lap === lap);
          const cheap = flag === "safety_car" ? " — parada barata sob safety car!" : flag === "virtual_safety_car" ? " — aproveitando o VSC." : "";
          lapEvents.push({ lap, kind: "pit", text: change
            ? `🔧 BOX! ${l.p.driver.code} entra nos boxes na volta ${lap} e coloca pneus ${COMPOUND_LABEL[change.compound]} (${change.reason})${cheap}`
            : `🔧 BOX! ${l.p.driver.code} entra nos boxes na volta ${lap} (${l.pitLaps.length > 1 ? `parada ${l.pitLaps.filter((x) => x <= lap).length} de ${l.pitLaps.length}` : "parada única"}, pneus ${COMPOUND_LABEL[compoundAt(l, lap)]})${cheap}` });
        } else {
          otherPitCodes.push(l.p.driver.code);
        }
      }
    }
    if (otherPitCodes.length > 0) {
      lapEvents.push({ lap, kind: "pit", text: `🔧 BOX na volta ${lap}: ${otherPitCodes.join(", ")} ${highlightedPitStops > 0 ? "também " : ""}${otherPitCodes.length === 1 ? "para" : "param"} nos boxes.` });
    }
    // Aviso de box no rádio: uma volta antes, o muro chama os carros do
    // jogador para a equipe ficar a postos — igual ao "BOX, BOX" da F1 real.
    if (lap < totalLaps) {
      for (const l of liveBy) {
        if (l.p.team.id !== state.playerTeamId || !l.pitLaps.includes(lap + 1)) continue;
        const change = l.compoundChanges.find((c) => c.lap === lap + 1);
        const tireNote = change ? ` Pneus ${COMPOUND_LABEL[change.compound]} a postos (${change.reason}).` : " Equipe de box a postos.";
        lapEvents.push({
          lap,
          kind: "pit_warning",
          text: `📻 AVISO DE BOX: “BOX, BOX, ${l.p.driver.code}!” ${l.p.driver.name} entra nos boxes na próxima volta (volta ${lap + 1}).${tireNote}`,
        });
      }
    }
    // Bandeira azul: carro que nesta volta passou a estar uma volta (ou mais)
    // atrás do líder vira retardatário. No máximo 2 avisos por volta,
    // priorizando os carros da equipe do jogador.
    {
      const leaderCode = perfs.find((x) => x.driver.id === order[0])?.driver.code ?? "";
      const newly: { text: string; player: boolean }[] = [];
      order.forEach((id, i) => {
        const now = lapsDown[i] ?? 0;
        const before = prevLapsDown.get(id) ?? 0;
        if (now > before && (flag === "green" || flag === "chequered")) {
          const d = perfs.find((x) => x.driver.id === id);
          if (d && now === 1) {
            newly.push({
              player: d.team.id === state.playerTeamId,
              text: `🔵 Bandeira azul! ${d.driver.code} (${d.team.short}) é alcançado por ${leaderCode} e toma uma volta do líder — vira retardatário na volta ${lap}.`,
            });
          } else if (d && d.team.id === state.playerTeamId) {
            // Voltas seguintes de atraso: o feed só destaca os carros do
            // jogador, para não inundar a transmissão em corridas longas.
            newly.push({
              player: true,
              text: `🔵 ${d.driver.code} (${d.team.short}) toma mais uma volta do líder ${leaderCode} — agora está ${now} voltas atrás.`,
            });
          }
        }
        prevLapsDown.set(id, now);
      });
      newly.sort((a, b) => Number(b.player) - Number(a.player));
      for (const n of newly.slice(0, 2)) lapEvents.push({ lap, kind: "lapped", text: n.text });
    }
    // Ultrapassagens e troca de liderança (comparando com a volta anterior).
    // Sob amarela, VSC, safety car ou vermelha não há ultrapassagem.
    if (lap > 1 && order.length > 1 && (flag === "green" || flag === "chequered")) {
      if (order[0] !== prevOrder[0]) {
        const newLeader = perfs.find((x) => x.driver.id === order[0]);
        const pitted = liveBy.find((l) => l.p.driver.id === prevOrder[0])?.pitLaps.includes(lap);
        if (newLeader && !pitted) lapEvents.push({ lap, kind: "lead", text: `🏁 ${newLeader.driver.code} assume a liderança na volta ${lap}!` });
      }
      const candidates: { pos: number; text: string; player: boolean }[] = [];
      const upto = Math.min(10, order.length);
      for (let pos = 0; pos < upto; pos++) {
        const id = order[pos]!;
        const prevPos = prevOrder.indexOf(id);
        if (prevPos > pos) {
          const passer = perfs.find((x) => x.driver.id === id);
          const passedId = prevOrder[pos];
          const passed = perfs.find((x) => x.driver.id === passedId);
          const passedPitted = liveBy.find((l) => l.p.driver.id === passedId)?.pitLaps.includes(lap);
          if (passer && passed && passedId !== id && !passedPitted) {
            candidates.push({ pos, player: passer.team.id === state.playerTeamId, text: `⚔️ ${passer.driver.code} ultrapassa ${passed.driver.code} e assume o P${pos + 1} na volta ${lap}.` });
          }
        }
      }
      candidates.sort((a, b) => Number(b.player) - Number(a.player) || a.pos - b.pos);
      for (const c of candidates.slice(0, 2)) lapEvents.push({ lap, kind: "overtake", text: c.text });
    }
    if (lap === totalLaps && winner) {
      lapEvents.push({ lap, kind: "finish", text: flag === "safety_car"
        ? `🏆 Bandeira quadriculada atrás do safety car! ${winner.driverName} vence ${race.gp} com o pelotão reagrupado.`
        : `🏆 Bandeira quadriculada! ${winner.driverName} vence ${race.gp}${wetness >= 38 ? " debaixo de chuva" : ""}!` });
    }
    events.push(...lapEvents);
    prevOrder = order;
  }

  // Volta mais rápida REAL: a menor volta registrada na cronometragem entre os
  // 10 primeiros (fora a volta de largada e a volta final, que fecha o resultado).
  let flDriverId: string | null = null;
  let flCode = "";
  let flTime = Number.POSITIVE_INFINITY;
  let flLapNum = -1;
  const top10Ids = new Set(finishers.slice(0, 10).map((f) => f.driver.id));
  for (const snapL of laps) {
    if (snapL.lap < 2 || snapL.lap >= totalLaps) continue;
    if (snapL.flag && snapL.flag !== "green") continue; // volta neutralizada não é volta rápida
    snapL.order.forEach((id, i) => {
      if (!top10Ids.has(id)) return;
      const lt = snapL.lapTimes[i];
      if (lt !== undefined && lt < flTime) {
        const d = perfs.find((x) => x.driver.id === id)?.driver;
        if (d) { flTime = lt; flDriverId = id; flCode = d.code; flLapNum = snapL.lap; }
      }
    });
  }
  if (flDriverId) {
    const row = results.find((r) => r.driverId === flDriverId);
    if (row) row.fastestLap = true;
    events.push({ lap: flLapNum, kind: "fastest", text: `⚡ Volta mais rápida da corrida: ${flCode} — ${fmtTime(flTime)} na volta ${flLapNum}.` });
    events.sort((a, b) => a.lap - b.lap);
  }
  // Tempos oficiais no resultado: tempo total do vencedor e gap real de cada
  // finalista, direto da cronometragem.
  const winnerRow = results[0];
  const winnerTotal = winnerRow && !winnerRow.dnf ? finalTotals.get(winnerRow.driverId) : undefined;
  if (winnerTotal !== undefined) {
    for (const r of results) {
      if (r.dnf) continue;
      const t = finalTotals.get(r.driverId);
      if (t === undefined) continue;
      r.gap = r3(t - winnerTotal);
      r.totalTime = r.pos === 1 ? t : null;
    }
  }
  record.baseLapTime = r3(baseLap);
  // Resumo oficial da prova: chuva, safety cars e bandeiras que realmente houve
  const countDeployments = (f: FlagState) => flagByLap.filter((x, i) => x === f && (i === 0 || flagByLap[i - 1] !== f)).length;
  const weatherSummary: RaceWeatherSummary = {
    headline: weatherPlan.headline, summary: weatherPlan.summary,
    startCondition: conditionOfWetness(weatherPlan.startWetness),
    peakWetness: Math.round(weatherPlan.peakWetness), rainLaps: weatherPlan.rainLaps,
    safetyCars: countDeployments("safety_car"),
    virtualSafetyCars: countDeployments("virtual_safety_car"),
    yellowFlags: countDeployments("yellow") + countDeployments("double_yellow"),
    redFlags: countDeployments("red"),
    neutralizedLaps: flagByLap.filter((f) => f !== "green").length,
    forecastRainChance: forecast.rainChance,
  };
  record.weather = weatherSummary;
  record.strategyNote += ` Tempo: ${weatherPlan.headline.replace(/^\S+\s/, "")} (previsão de chuva: ${forecast.rainChance}%).` +
    (weatherSummary.safetyCars ? ` Safety car ${weatherSummary.safetyCars}x.` : "") +
    (weatherSummary.virtualSafetyCars ? ` VSC ${weatherSummary.virtualSafetyCars}x.` : "") +
    (weatherSummary.redFlags ? ` Bandeira vermelha ${weatherSummary.redFlags}x.` : "") +
    (weatherSummary.yellowFlags ? ` Bandeira amarela ${weatherSummary.yellowFlags}x.` : "");
  if (weatherPlan.rainLaps >= 4 || weatherSummary.safetyCars || weatherSummary.redFlags) {
    logLine += ` ${weatherPlan.headline}.` +
      (weatherSummary.safetyCars ? ` Safety car ${weatherSummary.safetyCars}x.` : "") +
      (weatherSummary.redFlags ? ` Bandeira vermelha ${weatherSummary.redFlags}x.` : "");
  }

  return { record, driverStats, teamStats, juniorStats, sponsorEarned, financeEntries, budgetDelta, logLine, laps, events, baseLapTime: r3(baseLap), circuitKm, weather: weatherSummary, forecast };
}

// Aplica no campeonato tudo que computeRace calculou (fim da corrida ao vivo ou simulação direta).
export function applyComputedRace(state: GameState, c: ComputedRace) {
  for (const [id, d] of Object.entries(c.driverStats)) {
    const driver = state.drivers.find((x) => x.id === id);
    if (driver) {
      driver.points += d.points; driver.wins += d.wins; driver.podiums += d.podiums; driver.dnfs += d.dnfs;
      driver.careerWins = (driver.careerWins ?? 0) + d.wins;
      driver.careerPodiums = (driver.careerPodiums ?? 0) + d.podiums;
    }
  }
  for (const [id, t] of Object.entries(c.teamStats)) {
    const team = state.teams.find((x) => x.id === id);
    if (team) { team.points += t.points; team.wins += t.wins; }
  }
  for (const [id, j] of Object.entries(c.juniorStats)) {
    const junior = state.juniors.find((x) => x.id === id);
    if (junior) { junior.points += j.points; junior.wins += j.wins; }
  }
  for (const [id, earned] of Object.entries(c.sponsorEarned)) {
    const sponsor = (state.activeSponsors ?? []).find((x) => x.id === id);
    if (sponsor) sponsor.totalEarned = Math.round((sponsor.totalEarned + earned) * 10) / 10;
  }
  const playerTeam = state.teams.find((t) => t.id === state.playerTeamId);
  if (playerTeam) playerTeam.budget = Math.round((playerTeam.budget + c.budgetDelta) * 10) / 10;
  state.finances = [...c.financeEntries, ...state.finances];
  state.history.unshift(c.record);
  state.lastRace = c.record;
  state.log.unshift(c.logLine);
  state.round += 1;
  const nextRace = state.calendar[state.round];
  state.weatherForecast = nextRace ? forecastForRace(state.season, nextRace) : null;
}

export function simulateRace(state: GameState, strategy: Strategy): RaceRecord {
  const computed = computeRace(state, strategy);
  applyComputedRace(state, computed);
  return computed.record;
}

// Começa a corrida ao vivo: calcula tudo e guarda a linha do tempo para a
// tela reproduzir volta a volta. Nada entra no campeonato até finishLiveRace.
export function createLiveRace(state: GameState, strategy: Strategy): LiveRaceData {
  if (state.liveRace) throw new Error("Já há uma corrida ao vivo em andamento.");
  const race = state.calendar[state.round];
  if (!race) throw new Error("A temporada já terminou.");
  const computed = computeRace(state, strategy);
  const live: LiveRaceData = {
    season: state.season, round: race.round, gp: race.gp, circuit: race.circuit, country: race.country,
    totalLaps: race.laps, special: !!race.special, sprintWeekend: !!race.sprint,
    circuitKm: computed.circuitKm, baseLapTime: computed.baseLapTime,
    laps: computed.laps, events: computed.events, computed,
    weather: computed.weather, forecast: computed.forecast,
  };
  state.liveRace = live;
  return live;
}

export function finishLiveRace(state: GameState): RaceRecord {
  const live = state.liveRace;
  if (!live) throw new Error("Nenhuma corrida ao vivo em andamento.");
  state.liveRace = null;
  applyComputedRace(state, live.computed);
  return live.computed.record;
}

export function seasonEndSummary(state: GameState) {
  const driversSorted = [...state.drivers].filter((d) => d.teamId).sort((a, b) => b.points - a.points);
  const teamsSorted = [...state.teams].sort((a, b) => b.points - a.points);
  return { driversSorted, teamsSorted };
}

export function advanceSeason(state: GameState) {
  const { driversSorted, teamsSorted } = seasonEndSummary(state);
  const champ = driversSorted[0];
  const champTeam = state.teams.find((t) => t.id === champ?.teamId);
  const constChamp = teamsSorted[0];
  if (champ && constChamp) {
    state.champions.unshift({
      season: state.season, driverName: champ.name, driverCode: champ.code,
      teamName: champTeam?.name ?? "", constructorsName: constChamp.name,
    });
  }
  if (champ) champ.titles = (champ.titles ?? 0) + 1;
  // Resumo da virada de temporada: quem se aposentou, quem subiu e a nova
  // geração que chegou — exibido no começo da temporada seguinte.
  const review: SeasonReview = {
    fromSeason: state.season, retired: [], rookies: [], graduates: [], promotions: [],
    driverChampion: champ?.name ?? "", constructorsChampion: constChamp?.name ?? "",
  };
  // Prêmio de construtores para o jogador
  const playerPos = teamsSorted.findIndex((t) => t.id === state.playerTeamId) + 1;
  const prizeTable = [58, 52, 46, 40, 34, 29, 24, 19, 14, 10, 8, 6, 5, 4, 3];
  const prize = prizeTable[playerPos - 1] ?? 8;
  const playerTeam = state.teams.find((t) => t.id === state.playerTeamId);
  if (playerTeam) {
    playerTeam.budget = Math.round((playerTeam.budget + prize) * 10) / 10;
    state.finances.unshift({ label: `Prêmio do Mundial de Construtores — P${playerPos}`, amount: prize, round: 0, season: state.season });
  }

  // Envelhecimento, evolução e APOSENTADORIAS: como num jogo de carreira que
  // dura anos, os veteranos penduram o capacete e SAEM do jogo de vez — a
  // vaga deles é ocupada pela nova geração que vem da base.
  const retiredNow: Driver[] = [];
  for (const d of state.drivers) {
    d.age += 1;
    const dev = d.age <= 24 ? rand(0, 3) : d.age <= 30 ? rand(-1, 1.6) : rand(-2.6, 0.4);
    d.pace = Math.max(65, Math.min(99, Math.round(d.pace + dev)));
    d.racecraft = Math.max(65, Math.min(99, Math.round(d.racecraft + rand(-1, 1.4))));
    d.consistency = Math.max(65, Math.min(99, Math.round(d.consistency + rand(-1, 1.2))));
    if (d.contractYears > 0) d.contractYears -= 1;
    d.points = 0; d.wins = 0; d.podiums = 0; d.dnfs = 0;
    // A chance de pendurar o capacete cresce com a idade; quem está sem
    // equipe ou com o ritmo em queda se aposenta mais cedo. Aos 45, é certo.
    let retireChance = 0;
    if (d.age >= 45) retireChance = 1;
    else if (d.age >= 35) {
      retireChance = 0.06 + (d.age - 35) * 0.09;
      if (!d.teamId) retireChance += 0.25;
      if (d.pace <= 72) retireChance += 0.12;
    }
    if (retireChance > 0 && Math.random() < Math.min(0.97, retireChance)) retiredNow.push(d);
  }
  if (retiredNow.length) {
    const retiredIds = new Set(retiredNow.map((d) => d.id));
    for (const d of retiredNow) {
      const lastTeam = d.teamId ? state.teams.find((t) => t.id === d.teamId)?.name ?? "Sem equipe" : "Sem equipe";
      const info: RetiredDriverInfo = {
        name: d.name, code: d.code, nationality: d.nationality, age: d.age, lastTeam,
        careerWins: d.careerWins ?? 0, careerPodiums: d.careerPodiums ?? 0, titles: d.titles ?? 0,
      };
      review.retired.push(info);
      state.retiredGallery.unshift(info);
      state.log.unshift(`🏁 ${d.name} (${d.nationality}) anunciou a aposentadoria aos ${d.age} anos${d.teamId ? `, deixando a ${lastTeam}` : ""}. Fica na história: ${info.careerWins} vitória(s), ${info.careerPodiums} pódio(s)${info.titles ? ` e ${info.titles} título(s) mundial(is)` : ""}.`);
    }
    state.retiredGallery = (state.retiredGallery ?? []).slice(0, 30);
    state.drivers = state.drivers.filter((d) => !retiredIds.has(d.id));
  }
  // IA preenche vagas e faz trocas simples
  const free = state.drivers.filter((d) => !d.teamId).sort((a, b) => b.pace - a.pace);
  for (const team of state.teams) {
    let count = state.drivers.filter((d) => d.teamId === team.id).length;
    while (count < 2 && free.length) {
      const pick = free.shift();
      if (!pick) break;
      pick.teamId = team.id; pick.contractYears = 2;
      state.log.unshift(`${pick.name} assinou com a ${team.name}.`);
      count += 1;
    }
  }
  // Evolução dos carros: regressão à média + investimento da IA
  for (const t of state.teams) {
    const invest = t.id === state.playerTeamId ? 0 : rand(-1.5, 3.2);
    for (const k of ["aero", "engine", "chassis"] as const) {
      const cur = t.car[k];
      const regressed = cur + (86 - cur) * 0.12 + invest + rand(-1.5, 1.5);
      t.car[k] = Math.max(60, Math.min(99, Math.round(regressed)));
    }
    t.car.reliability = Math.max(60, Math.min(99, Math.round(t.car.reliability + rand(-2, 2.5))));
    t.points = 0; t.wins = 0;
    if (t.id !== state.playerTeamId) t.budget = Math.max(30, Math.round((t.budget + rand(-4, 10)) * 10) / 10);
  }
  // Categorias de base: a escada gira todo ano — os melhores da F2 se formam
  // para a F1, os melhores da F3 sobem para a F2, quem estagna deixa a base e
  // uma NOVA GERAÇÃO de novatos fictícios (nomes inventados, nacionalidades
  // variadas) repõe a Fórmula 3, mantendo os grids de 12 por categoria.
  const f2Size = state.juniors.filter((j) => j.series === "F2").length;
  const f3Size = state.juniors.filter((j) => j.series === "F3").length;
  const f2Sorted = state.juniors.filter((j) => j.series === "F2").sort((a, b) => b.points - a.points || b.wins - a.wins);
  const f3Sorted = state.juniors.filter((j) => j.series === "F3").sort((a, b) => b.points - a.points || b.wins - a.wins);
  const f2Champ = f2Sorted[0];
  if (f2Champ) state.log.unshift(`Base: ${f2Champ.name} (${f2Champ.nationality}) foi o campeão da Fórmula 2.`);
  const f3Champ = f3Sorted[0];
  if (f3Champ) state.log.unshift(`Base: ${f3Champ.name} (${f3Champ.nationality}) foi o campeão da Fórmula 3.`);
  // Envelhecimento e evolução da base
  for (const j of state.juniors) {
    j.age += 1;
    const dev = j.age <= 20 ? rand(0, 3) : j.age <= 23 ? rand(-0.5, 2) : rand(-2, 0.5);
    j.talent = Math.max(60, Math.min(95, Math.round(j.talent + dev + (j.academy ? 0.7 : 0))));
    j.points = 0; j.wins = 0;
  }
  // Quem passa da idade sem avançar deixa as categorias de base — menos o
  // top 3 de cada categoria (que vai subir) e quem está na academia do jogador.
  const protectedIds = new Set([...f2Sorted.slice(0, 3), ...f3Sorted.slice(0, 3)].map((j) => j.id));
  const stalled = state.juniors.filter((j) => !j.academy && !protectedIds.has(j.id)
    && ((j.series === "F3" && j.age >= 25) || (j.series === "F2" && j.age >= 28)));
  for (const s of stalled) {
    state.log.unshift(`Base: ${s.name} (${s.nationality}) deixou a ${s.series} aos ${s.age} anos, sem conseguir avançar.`);
  }
  if (stalled.length) {
    const stalledIds = new Set(stalled.map((s) => s.id));
    state.juniors = state.juniors.filter((j) => !stalledIds.has(j.id));
  }
  // Top 3 da F2 sobem para o mercado da F1 como agentes livres
  const graduates = f2Sorted.slice(0, 3);
  const driverCodes = new Set(state.drivers.map((d) => d.code));
  for (const g of graduates) {
    let code = g.code;
    if (driverCodes.has(code)) {
      const surname = g.name.split(" ").at(-1) ?? g.code;
      const alt = codeCandidates(surname, g.name.split(" ")[0] ?? "").find((c) => !driverCodes.has(c));
      if (alt) code = alt;
    }
    driverCodes.add(code);
    state.drivers.push({
      id: `d-grad-${g.id}-${state.season}`,
      name: g.name, code, nationality: g.nationality, age: g.age,
      pace: Math.min(92, g.talent), racecraft: Math.max(65, g.talent - 3), consistency: Math.max(65, g.talent - 2),
      teamId: null, salary: Math.round((1 + Math.max(0, g.talent - 78) * 0.25) * 10) / 10,
      points: 0, wins: 0, podiums: 0, dnfs: 0, contractYears: 0,
      careerWins: 0, careerPodiums: 0, titles: 0,
    });
    review.graduates.push(g.name);
    state.log.unshift(g.academy
      ? `${g.name} (${g.nationality}), da sua academia, se formou na F2 e agora está no mercado da Fórmula 1.`
      : `${g.name} (${g.nationality}) se formou na F2 e entrou no mercado da Fórmula 1.`);
  }
  const graduateIds = new Set(graduates.map((g) => g.id));
  state.juniors = state.juniors.filter((j) => !graduateIds.has(j.id));
  // Promoção da F3 para a F2: no mínimo o top 3 — e mais, se for preciso
  // recompor o grid da F2 depois das formaturas e saídas.
  const f2Now = state.juniors.filter((j) => j.series === "F2").length;
  const f3Available = state.juniors.filter((j) => j.series === "F3").length;
  const promoteCount = Math.min(f3Available, Math.max(3, f2Size - f2Now));
  for (const p of f3Sorted.slice(0, promoteCount)) {
    const j = state.juniors.find((x) => x.id === p.id);
    if (j) {
      j.series = "F2";
      review.promotions.push(j.name);
      state.log.unshift(`${j.name} (${j.nationality}) subiu da F3 para a Fórmula 2.`);
    }
  }
  // Nova geração de novatos fictícios repõe a Fórmula 3
  const f3Now = state.juniors.filter((j) => j.series === "F3").length;
  const rookieNeed = Math.max(0, f3Size - f3Now);
  if (rookieNeed > 0) {
    const usedNames = new Set<string>([
      ...state.drivers.map((d) => d.name.toLowerCase()),
      ...state.juniors.map((j) => j.name.toLowerCase()),
      ...(state.retiredGallery ?? []).map((r) => r.name.toLowerCase()),
    ]);
    const usedCodes = new Set<string>([...state.drivers.map((d) => d.code), ...state.juniors.map((j) => j.code)]);
    for (let i = 0; i < rookieNeed; i++) {
      const r = generateRookie(usedNames, usedCodes);
      if (!r) break;
      const rookie: JuniorDriver = {
        id: `j3-r${state.season}-${i}-${Math.floor(Math.random() * 1000000)}`,
        name: r.name, code: r.code, nationality: r.nationality,
        age: 16 + Math.floor(Math.random() * 4), talent: Math.round(rand(70, 84)),
        series: "F3", points: 0, wins: 0, academy: false,
      };
      state.juniors.push(rookie);
      review.rookies.push({ name: r.name, code: r.code, nationality: r.nationality, age: rookie.age, talent: rookie.talent });
    }
    if (review.rookies.length) {
      state.log.unshift(`Base: nova geração na Fórmula 3 — ${review.rookies.map((r) => `${r.name} (${r.nationality}, ${r.age} anos)`).join(", ")}. Nomes fictícios, países diferentes: são os talentos que vão brigar pela F1 nos próximos anos.`);
    }
  }

  // Patrocínios: metas de Construtores são cobradas no fim da temporada.
  // Quem cumpre a meta e ainda tem contrato fica; quem não cumpre, sai insatisfeito.
  if (playerTeam) {
    const kept: ActiveSponsor[] = [];
    for (const s of state.activeSponsors ?? []) {
      s.seasonsRemaining -= 1;
      if (s.minPosition !== null && playerPos > s.minPosition) {
        state.log.unshift(`Patrocínio encerrado: a ${s.company} exigia P${s.minPosition} ou melhor nos Construtores e a equipe terminou em P${playerPos}.`);
      } else if (s.seasonsRemaining <= 0) {
        state.log.unshift(`O contrato com a ${s.company} chegou ao fim (${s.durationSeasons} temporada(s), total de US$ ${s.totalEarned.toFixed(1)} mi recebidos).`);
      } else {
        kept.push(s);
      }
    }
    state.activeSponsors = kept;
    // Propostas antigas expiram na virada; empresas novas chegam conforme a reputação (posição final).
    const exclude = [...kept.map((s) => s.company)];
    state.sponsorOffers = generateSponsorOffers(playerTeam, state.season + 1, exclude, 5, sponsorPrestigeForPosition(playerPos));
    if (state.sponsorOffers.length) {
      state.log.unshift(`${state.sponsorOffers.length} empresas querem patrocinar a equipe na nova temporada — veja a aba Patrocínios.`);
    }
  }

  state.seasonReview = review;
  state.season += 1;
  state.round = 0;
  state.lastRace = null;
  state.calendar = buildCalendar(state.customRaces ?? []);
  state.weatherForecast = state.calendar[0] ? forecastForRace(state.season, state.calendar[0]) : null;
  state.log.unshift(`Temporada ${state.season} começou. Prêmio de construtores creditado: US$ ${prize} mi (P${playerPos}).`);
}
