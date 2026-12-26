import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { eq } from "drizzle-orm";
import * as schema from "./schema";
import {
advanceSeason, catalog, createCustomGame, createGame, createLiveRace, ensureCurrent, finishLiveRace, simulateRace, upgradeCost,
ENGINE_SUPPLIERS, TIRE_BRANDS, generateSponsorOffers, sponsorPrestigeForPosition,
MAX_ACTIVE_SPONSORS, MAX_SPONSOR_OFFERS, SEEK_SPONSOR_COST, MAX_CUSTOM_RACES,
type GameState, type Strategy, type SponsorPlacement,
} from "./game";

const stateResponse = z.object({ state: z.any().nullable() });

/* ---------------- Login e senha ----------------
   Cada conta (usuário + senha) tem a SUA carreira: a linha de game_state
   usa o id do usuário como chave, então um jogador nunca vê nem altera a
   carreira de outro. A carreira antiga (id 1, de antes do login) é adotada
   pela primeira conta criada. Senhas nunca são guardadas em texto puro:
   PBKDF2 com salt aleatório por usuário. A sessão é um token aleatório
   guardado no aparelho do jogador e enviado em toda ação do jogo. */

const SESSION_DAYS = 30;
const RESET_CODE_MINUTES = 30;

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

// PBKDF2 (Web Crypto) com salt aleatório por usuário — a senha em si nunca é guardada.
async function hashPassword(password: string): Promise<string> {
  const salt = randomHex(16);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: hexToBytes(salt), iterations: 120000, hash: "SHA-256" }, key, 256);
  const hash = Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
  return `${salt}:${hash}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: hexToBytes(salt), iterations: 120000, hash: "SHA-256" }, key, 256);
  const candidate = Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
  if (candidate.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) diff |= candidate.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

// Aparelho confiável: a cada login/registro o aparelho recebe um token
// secreto (guardado só o hash). O código de recuperação de senha só é
// gerado para quem apresenta esse token — ou seja, no aparelho onde a
// conta já entrou antes. Sem isso, qualquer pessoa que soubesse o login
// poderia pedir o código e tomar a conta.
async function sha256Hex(text: string): Promise<string> {
  const bits = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function createDeviceToken(ctx: Ctx, userId: number): Promise<string> {
  const db = ctx.db<typeof schema>();
  const token = randomHex(32);
  await db.insert(schema.trustedDevices).values({ userId, tokenHash: await sha256Hex(token) });
  const mine = await db.select().from(schema.trustedDevices).where(eq(schema.trustedDevices.userId, userId));
  const excess = mine.sort((a, b) => a.id - b.id).slice(0, Math.max(0, mine.length - 8));
  for (const old of excess) await db.delete(schema.trustedDevices).where(eq(schema.trustedDevices.id, old.id));
  return token;
}
async function isTrustedDevice(ctx: Ctx, userId: number, deviceToken: string): Promise<boolean> {
  if (!deviceToken || deviceToken.length < 32) return false;
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.trustedDevices).where(eq(schema.trustedDevices.tokenHash, await sha256Hex(deviceToken)));
  return rows[0]?.userId === userId;
}

async function createSession(ctx: Ctx, userId: number): Promise<string> {
  const db = ctx.db<typeof schema>();
  const token = randomHex(32);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(schema.sessions).values({ token, userId, expiresAt });
  return token;
}

type AuthedUser = { id: number; username: string };

async function requireUser(ctx: Ctx, token: string): Promise<AuthedUser> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.sessions).where(eq(schema.sessions.token, token));
  const session = rows[0];
  if (!session || session.expiresAt.getTime() < Date.now()) {
    throw new Error("Você precisa entrar com seu login e senha para jogar.");
  }
  const userRows = await db.select().from(schema.users).where(eq(schema.users.id, session.userId));
  const user = userRows[0];
  if (!user) throw new Error("Conta não encontrada. Entre novamente.");
  return { id: user.id, username: user.username };
}

async function loadState(ctx: Ctx, userId: number): Promise<GameState | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.gameState).where(eq(schema.gameState.id, userId));
  const row = rows[0];
  if (!row) return null;
  try { return ensureCurrent(JSON.parse(row.stateJson) as GameState); } catch { return null; }
}

async function saveState(ctx: Ctx, userId: number, state: GameState) {
  const db = ctx.db<typeof schema>();
  const json = JSON.stringify(state);
  const existing = await db.select().from(schema.gameState).where(eq(schema.gameState.id, userId));
  if (existing.length) {
    await db.update(schema.gameState).set({ stateJson: json, updatedAt: new Date() }).where(eq(schema.gameState.id, userId));
  } else {
    await db.insert(schema.gameState).values({ id: userId, stateJson: json });
  }
  ctx.invalidateQueries();
}


/* ---------------- Modo aberto, sem conta (para testes) ----------------
   A pedido do dono, o jogo abre direto, sem login: todas as ações do jogo
   leem e gravam UMA carreira compartilhada, no slot 1 de game_state — que é
   a carreira original, adotada pela primeira conta criada. Se o slot 1
   estiver vazio e existir carreira de uma conta antiga, a mais recente é
   adotada uma única vez, para nenhum progresso se perder. As contas, senhas
   e sessões continuam guardadas (ações de login abaixo, sem uso na tela)
   para quando o login voltar na publicação. */
const OPEN_CAREER_ID = 1;

async function loadOpenState(ctx: Ctx): Promise<GameState | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.gameState).where(eq(schema.gameState.id, OPEN_CAREER_ID));
  const row = rows[0];
  if (row) {
    try {
      const parsed = JSON.parse(row.stateJson) as GameState | null;
      return parsed ? ensureCurrent(parsed) : null;
    } catch { return null; }
  }
  const all = await db.select().from(schema.gameState);
  const latest = all
    .filter((r) => r.id !== OPEN_CAREER_ID)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
  if (!latest) return null;
  await db.insert(schema.gameState).values({ id: OPEN_CAREER_ID, stateJson: latest.stateJson });
  try { return ensureCurrent(JSON.parse(latest.stateJson) as GameState); } catch { return null; }
}

async function saveOpenState(ctx: Ctx, state: GameState) {
  await saveState(ctx, OPEN_CAREER_ID, state);
}

const tokenField = z.string().min(10).max(200);

// O login pode ser o nome da pessoa, com espaços e acentos ("Maria Silva").
// Espaços repetidos viram um só, para "Maria  Silva" e "Maria Silva"
// serem a mesma conta na busca e na unicidade.
function normalizeUsername(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}
function usernameKey(raw: string): string {
  return normalizeUsername(raw).toLowerCase();
}
const authResponse = z.object({
  ok: z.literal(true),
  token: z.string(),
  deviceToken: z.string(),
  username: z.string(),
  hasCareer: z.boolean(),
});

const strategySchema = z.object({
  compound: z.enum(["soft", "medium", "hard", "intermediate", "wet"]),
  stops: z.union([z.literal(1), z.literal(2)]),
  aggression: z.enum(["conservative", "balanced", "aggressive"]),
});

export const Actions = {
  register: defineAction({
    description: "Cria uma conta nova do Formula Pro Racing com login e senha e já entra no jogo; a primeira conta criada adota a carreira que já existia antes do login.",
    request: z.object({
      username: z.string().trim().min(3).max(24).regex(/^[\p{L}\p{N} _.-]+$/u, "Use só letras, números, espaços, ponto, traço ou _."),
      password: z.string().min(6).max(72),
    }),
    response: authResponse,
    async handler(ctx, args): Promise<z.infer<typeof authResponse>> {
      const db = ctx.db<typeof schema>();
      const displayName = normalizeUsername(args.username);
      const lower = displayName.toLowerCase();
      const existing = await db.select().from(schema.users).where(eq(schema.users.usernameLower, lower));
      if (existing.length) throw new Error("Esse login já está em uso. Escolha outro ou toque em Entrar.");
      const inserted = await db.insert(schema.users).values({
        username: displayName, usernameLower: lower, passwordHash: await hashPassword(args.password),
      }).returning({ id: schema.users.id });
      const userId = inserted[0]?.id;
      if (!userId) throw new Error("Não foi possível criar a conta. Tente de novo.");
      const token = await createSession(ctx, userId);
      const deviceToken = await createDeviceToken(ctx, userId);
      const career = await loadState(ctx, userId);
      return { ok: true as const, token, deviceToken, username: displayName, hasCareer: !!career };
    },
  }),

  login: defineAction({
    description: "Entra no Formula Pro Racing com login e senha e devolve o token de sessão da conta.",
    request: z.object({
      username: z.string().trim().min(1).max(24),
      password: z.string().min(1).max(72),
    }),
    response: authResponse,
    async handler(ctx, args): Promise<z.infer<typeof authResponse>> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.users).where(eq(schema.users.usernameLower, usernameKey(args.username)));
      const user = rows[0];
      if (!user || !(await verifyPassword(args.password, user.passwordHash))) {
        throw new Error("Login ou senha incorretos. Confira e tente de novo.");
      }
      const token = await createSession(ctx, user.id);
      const deviceToken = await createDeviceToken(ctx, user.id);
      const career = await loadState(ctx, user.id);
      return { ok: true as const, token, deviceToken, username: user.username, hasCareer: !!career };
    },
  }),

  requestPasswordReset: defineAction({
    description: "Gera um código de recuperação de 6 dígitos (válido por 30 minutos) apenas no aparelho confiável da conta — aquele onde ela já entrou antes e que apresenta o token de aparelho; sem esse token nenhum código é gerado, para ninguém tomar a conta de outro jogador só sabendo o login.",
    request: z.object({ username: z.string().trim().min(1).max(24), deviceToken: z.string().max(200).optional() }),
    response: z.object({ ok: z.literal(true), code: z.string().nullable(), expiresMinutes: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; code: string | null; expiresMinutes: number }> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.users).where(eq(schema.users.usernameLower, usernameKey(args.username)));
      const user = rows[0];
      // Resposta igual exista ou não a conta — e nenhum código sem o token
      // do aparelho confiável, para não revelar logins nem permitir tomada
      // de conta por quem só sabe o nome de usuário.
      if (!user || !(await isTrustedDevice(ctx, user.id, args.deviceToken ?? ""))) {
        return { ok: true as const, code: null, expiresMinutes: RESET_CODE_MINUTES };
      }
      const code = String(Math.floor(100000 + Math.random() * 900000));
      await db.insert(schema.passwordResets).values({
        userId: user.id,
        codeHash: await hashPassword(code),
        expiresAt: new Date(Date.now() + RESET_CODE_MINUTES * 60 * 1000),
      });
      return { ok: true as const, code, expiresMinutes: RESET_CODE_MINUTES };
    },
  }),

  resetPassword: defineAction({
    description: "Troca a senha da conta usando o código de recuperação de 6 dígitos, apenas no aparelho confiável da conta; o código é de uso único, morre após 5 tentativas erradas e todas as sessões e aparelhos antigos são encerrados.",
    request: z.object({
      username: z.string().trim().min(1).max(24),
      code: z.string().trim().regex(/^\d{6}$/, "O código tem 6 dígitos."),
      newPassword: z.string().min(6).max(72),
      deviceToken: z.string().max(200).optional(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.users).where(eq(schema.users.usernameLower, usernameKey(args.username)));
      const user = rows[0];
      const genericError = "Código inválido ou expirado. Peça um código novo em “Esqueci minha senha”, neste aparelho onde você já entrou na conta.";
      if (!user || !(await isTrustedDevice(ctx, user.id, args.deviceToken ?? ""))) throw new Error(genericError);
      const resets = await db.select().from(schema.passwordResets).where(eq(schema.passwordResets.userId, user.id));
      const valid = resets
        .filter((r) => !r.usedAt && r.expiresAt.getTime() >= Date.now() && (r.attempts ?? 0) < 5)
        .sort((a, b) => b.id - a.id);
      let matched: (typeof valid)[number] | undefined;
      for (const r of valid) {
        if (await verifyPassword(args.code, r.codeHash)) { matched = r; break; }
      }
      if (!matched) {
        // Tentativa errada conta contra o código mais recente; na quinta,
        // ele é invalidado — sem força bruta nos 30 minutos de validade.
        const latest = valid[0];
        if (latest) {
          const attempts = (latest.attempts ?? 0) + 1;
          await db.update(schema.passwordResets)
            .set(attempts >= 5 ? { attempts, usedAt: new Date() } : { attempts })
            .where(eq(schema.passwordResets.id, latest.id));
        }
        throw new Error(genericError);
      }
      await db.update(schema.passwordResets).set({ usedAt: new Date() }).where(eq(schema.passwordResets.id, matched.id));
      await db.update(schema.users).set({ passwordHash: await hashPassword(args.newPassword) }).where(eq(schema.users.id, user.id));
      await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
      await db.delete(schema.trustedDevices).where(eq(schema.trustedDevices.userId, user.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  logout: defineAction({
    description: "Sai da conta do Formula Pro Racing neste aparelho, encerrando a sessão.",
    request: z.object({ token: tokenField }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.sessions).where(eq(schema.sessions.token, args.token));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getSession: defineAction({
    description: "Confere se o token de sessão ainda é válido e devolve o login da conta (ou usuário nulo).",
    request: z.object({ token: z.string().max(200) }),
    response: z.object({ user: z.object({ username: z.string() }).nullable() }),
    async handler(ctx, args) {
      if (!args.token) return { user: null };
      try {
        const user = await requireUser(ctx, args.token);
        return { user: { username: user.username } };
      } catch {
        return { user: null };
      }
    },
  }),
  trustCurrentDevice: defineAction({
    description: "Registra este aparelho como confiável para a conta da sessão atual, para ele poder gerar o código de recuperação de senha depois; usado para contas que já estavam logadas antes desta proteção existir.",
    request: z.object({ token: tokenField }),
    response: z.object({ ok: z.literal(true), deviceToken: z.string() }),
    async handler(ctx, args): Promise<{ ok: true; deviceToken: string }> {
      const user = await requireUser(ctx, args.token);
      return { ok: true as const, deviceToken: await createDeviceToken(ctx, user.id) };
    },
  }),
  getCatalog: defineAction({
    description: "Retorna as equipes, pilotos titulares e o calendário para a tela de nova carreira.",
    request: z.object({}),
    response: z.object({ catalog: z.any() }),
    async handler() {
      return { catalog: catalog() };
    },
  }),

  getState: defineAction({
    description: "Retorna a carreira salva atual do modo aberto (sem conta), ou null se ainda não há carreira.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx) {
      return { state: await loadOpenState(ctx) };
    },
  }),

  newGame: defineAction({
    description: "Começa uma nova carreira no Formula Pro Racing assumindo a equipe escolhida, apagando a carreira anterior.",
    request: z.object({ teamId: z.string().min(1).max(40) }),
    response: stateResponse,
    async handler(ctx, args) {
      const cat = catalog();
      if (!cat.teams.some((t) => t.id === args.teamId)) throw new Error("Equipe inválida.");
      const state = createGame(args.teamId);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  createCustomTeam: defineAction({
    description: "Cria uma carreira com a equipe nova do jogador (nome, cor, país, dois pilotos, chefe de equipe, engenheiro-chefe, fabricante de motor e marca de pneus), que entra como o 15º construtor do grid.",
    request: z.object({
      name: z.string().trim().min(3).max(30),
      short: z.string().trim().min(2).max(3),
      color: z.string().min(4).max(9),
      country: z.string().min(2).max(40),
      driverIds: z.tuple([z.string().min(1).max(40), z.string().min(1).max(40)]),
      principalId: z.string().min(1).max(40),
      engineerId: z.string().min(1).max(40),
      engineSupplierId: z.string().min(1).max(40),
      tireBrandId: z.string().min(1).max(40),
    }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = createCustomGame(args);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  signAcademy: defineAction({
    description: "Contrata um piloto da Fórmula 2 ou Fórmula 3 para a academia de jovens da equipe do jogador (máx. 2, taxa única).",
    request: z.object({ juniorId: z.string().min(1).max(40) }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const team = state.teams.find((t) => t.id === state.playerTeamId);
      if (!team) throw new Error("Equipe não encontrada.");
      const junior = state.juniors.find((j) => j.id === args.juniorId);
      if (!junior) throw new Error("Piloto de base não encontrado.");
      if (junior.academy) throw new Error("Esse piloto já está na sua academia.");
      const mine = state.juniors.filter((j) => j.academy);
      if (mine.length >= 2) throw new Error("Sua academia já tem 2 pilotos. Libere um para contratar outro.");
      const fee = 1.5;
      if (team.budget < fee) throw new Error(`Caixa insuficiente: a taxa da academia é US$ ${fee.toFixed(1)} mi.`);
      team.budget = Math.round((team.budget - fee) * 10) / 10;
      junior.academy = true;
      state.finances.unshift({ label: `Academia — assinatura de ${junior.name} (${junior.series})`, amount: -fee, round: (state.calendar[state.round]?.round ?? state.calendar.length), season: state.season });
      state.log.unshift(`${junior.name} (${junior.series}) entrou para a academia da ${team.name}.`);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  releaseAcademy: defineAction({
    description: "Libera um piloto da academia de jovens da equipe do jogador.",
    request: z.object({ juniorId: z.string().min(1).max(40) }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const junior = state.juniors.find((j) => j.id === args.juniorId);
      if (!junior || !junior.academy) throw new Error("Esse piloto não está na sua academia.");
      junior.academy = false;
      state.log.unshift(`${junior.name} foi liberado da academia.`);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  resetGame: defineAction({
    description: "Apaga a carreira salva para começar outra do zero.",
    request: z.object({}),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.gameState).where(eq(schema.gameState.id, OPEN_CAREER_ID));
      if (existing.length) {
        await db.update(schema.gameState).set({ stateJson: "null", updatedAt: new Date() }).where(eq(schema.gameState.id, OPEN_CAREER_ID));
      } else {
        await db.insert(schema.gameState).values({ id: OPEN_CAREER_ID, stateJson: "null" });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  simulateRace: defineAction({
    description: "Simula o próximo Grande Prêmio com a estratégia escolhida (pneus — incluindo intermediários e chuva extrema —, paradas e ritmo), com chuva, safety car e bandeiras afetando o resultado, e atualiza pontos, caixa e histórico.",
    request: z.object({ strategy: strategySchema }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      simulateRace(state, args.strategy as Strategy);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  startLiveRace: defineAction({
    description: "Começa a corrida ao vivo do próximo GP com a estratégia escolhida (inclui pneus intermediários e de chuva extrema): gera a linha do tempo volta a volta com chuva, pista molhando e secando, safety car, VSC, bandeiras amarela/vermelha/verde, posições, tempos, ultrapassagens, aviso de box no rádio uma volta antes da parada dos carros do jogador, paradas nos boxes e abandonos para a tela reproduzir em tempo real.",
    request: z.object({ strategy: strategySchema }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      createLiveRace(state, args.strategy as Strategy);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  finishLiveRace: defineAction({
    description: "Encerra a corrida ao vivo em andamento e aplica o resultado final ao campeonato (pontos, caixa, patrocínios, histórico e categorias de base).",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      finishLiveRace(state);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  upgradeCar: defineAction({
    description: "Investe o caixa da equipe em +2 pontos de aerodinâmica, motor, chassi ou confiabilidade do carro.",
    request: z.object({ area: z.enum(["aero", "engine", "chassis", "reliability"]) }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const team = state.teams.find((t) => t.id === state.playerTeamId);
      if (!team) throw new Error("Equipe não encontrada.");
      const current = team.car[args.area];
      if (current >= 99) throw new Error("Esse atributo já está no máximo (99).");
      const cost = upgradeCost(current);
      if (team.budget < cost) throw new Error(`Caixa insuficiente: o upgrade custa US$ ${cost.toFixed(1)} mi.`);
      team.budget = Math.round((team.budget - cost) * 10) / 10;
      team.car[args.area] = Math.min(99, current + 2);
      const labels: Record<string, string> = { aero: "Aerodinâmica", engine: "Motor", chassis: "Chassi", reliability: "Confiabilidade" };
      state.finances.unshift({ label: `Desenvolvimento — ${labels[args.area]} +2`, amount: -cost, round: (state.calendar[state.round]?.round ?? state.calendar.length), season: state.season });
      state.log.unshift(`${labels[args.area]} melhorada para ${team.car[args.area]} (custo US$ ${cost.toFixed(1)} mi).`);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  upgradeFacilities: defineAction({
    description: "Melhora a fábrica/instalações da equipe em +2 pontos, o que barateia custos operacionais futuros na simulação.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const team = state.teams.find((t) => t.id === state.playerTeamId);
      if (!team) throw new Error("Equipe não encontrada.");
      if (team.facilities >= 99) throw new Error("Instalações já estão no nível máximo.");
      const cost = Math.round((5 + Math.max(0, team.facilities - 65) * 0.5) * 10) / 10;
      if (team.budget < cost) throw new Error(`Caixa insuficiente: custa US$ ${cost.toFixed(1)} mi.`);
      team.budget = Math.round((team.budget - cost) * 10) / 10;
      team.facilities = Math.min(99, team.facilities + 2);
      state.finances.unshift({ label: "Expansão das instalações +2", amount: -cost, round: (state.calendar[state.round]?.round ?? state.calendar.length), season: state.season });
      state.log.unshift(`Instalações melhoradas para ${team.facilities}.`);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  hireDriver: defineAction({
    description: "Contrata um piloto livre ou de outra equipe (com multa) para substituir um dos pilotos da equipe do jogador.",
    request: z.object({
      driverId: z.string().min(1).max(40),
      replaceDriverId: z.string().min(1).max(40),
    }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const team = state.teams.find((t) => t.id === state.playerTeamId);
      if (!team) throw new Error("Equipe não encontrada.");
      const incoming = state.drivers.find((d) => d.id === args.driverId);
      const outgoing = state.drivers.find((d) => d.id === args.replaceDriverId);
      if (!incoming || !outgoing) throw new Error("Piloto não encontrado.");
      if (outgoing.teamId !== state.playerTeamId) throw new Error("O piloto substituído precisa ser da sua equipe.");
      if (incoming.teamId === state.playerTeamId) throw new Error("Esse piloto já está na sua equipe.");
      // Custo: salário do 1º ano + multa se tiver equipe
      const buyout = incoming.teamId ? Math.round(incoming.salary * 1.2 * 10) / 10 : 0;
      const total = Math.round((incoming.salary + buyout) * 10) / 10;
      if (team.budget < total) throw new Error(`Caixa insuficiente: a contratação custa US$ ${total.toFixed(1)} mi (salário + multa).`);
      const oldTeamId = incoming.teamId;
      team.budget = Math.round((team.budget - total) * 10) / 10;
      incoming.teamId = state.playerTeamId;
      incoming.contractYears = 2;
      incoming.points = 0; incoming.wins = 0; incoming.podiums = 0; incoming.dnfs = 0;
      outgoing.teamId = oldTeamId; // troca direta se veio de outra equipe; senão vira livre
      outgoing.contractYears = oldTeamId ? 1 : 0;
      outgoing.points = 0; outgoing.wins = 0; outgoing.podiums = 0; outgoing.dnfs = 0;
      state.finances.unshift({ label: `Contratação de ${incoming.name} (troca por ${outgoing.name})`, amount: -total, round: (state.calendar[state.round]?.round ?? state.calendar.length), season: state.season });
      state.log.unshift(`${incoming.name} é o novo piloto da ${team.name}, no lugar de ${outgoing.name}. Custo: US$ ${total.toFixed(1)} mi.`);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  acceptSponsor: defineAction({
    description: "Aceita a proposta de uma empresa e assina o patrocínio da equipe do jogador (bônus na assinatura e valor anual pago por GP).",
    request: z.object({ offerId: z.string().min(1).max(90) }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const team = state.teams.find((t) => t.id === state.playerTeamId);
      if (!team) throw new Error("Equipe não encontrada.");
      const offer = state.sponsorOffers.find((o) => o.id === args.offerId);
      if (!offer) throw new Error("Essa proposta não está mais disponível.");
      if (state.activeSponsors.length >= MAX_ACTIVE_SPONSORS) throw new Error(`Sua equipe já tem ${MAX_ACTIVE_SPONSORS} patrocinadores (o máximo). Encerre um contrato para abrir espaço.`);
      if (offer.tier === "title" && state.activeSponsors.some((s) => s.tier === "title")) throw new Error("Sua equipe já tem um patrocinador master. Encerre o contrato atual para trocar de master.");
      state.sponsorOffers = state.sponsorOffers.filter((o) => o.id !== offer.id);
      const active = { ...offer, seasonsRemaining: offer.durationSeasons, signedSeason: state.season, totalEarned: offer.signingBonus };
      state.activeSponsors.push(active);
      // Posição padrão no carro: master na lateral, grande na tampa do motor, pequeno no bico
      const used = new Set(Object.values(state.sponsorPlacements));
      const prefs: SponsorPlacement[] = offer.tier === "title" ? ["sidepod", "enginecover", "rearwing"] : offer.tier === "major" ? ["enginecover", "sidepod", "rearwing"] : ["nose", "halo", "frontwing"];
      const placement = prefs.find((p) => !used.has(p)) ?? "none";
      if (placement !== "none") state.sponsorPlacements[active.id] = placement;
      team.budget = Math.round((team.budget + offer.signingBonus) * 10) / 10;
      state.finances.unshift({ label: `Patrocínio ${offer.company} — bônus de assinatura`, amount: offer.signingBonus, round: (state.calendar[state.round]?.round ?? state.calendar.length), season: state.season });
      state.log.unshift(`${offer.company} é a nova patrocinadora da ${team.name}: ${offer.annualValue.toFixed(1)} mi/temporada por ${offer.durationSeasons} temporada(s)${offer.minPosition ? `, com meta de P${offer.minPosition} nos Construtores` : ""}. Bônus de assinatura: US$ ${offer.signingBonus.toFixed(1)} mi.`);
      // Reposição: outra empresa entra na fila de interessados
      const exclude = [...state.activeSponsors.map((s) => s.company), ...state.sponsorOffers.map((o) => o.company)];
      state.sponsorOffers.push(...generateSponsorOffers(team, state.season, exclude, 1));
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  dismissSponsorOffer: defineAction({
    description: "Recusa a proposta de patrocínio de uma empresa; outra interessada pode aparecer no lugar.",
    request: z.object({ offerId: z.string().min(1).max(90) }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const team = state.teams.find((t) => t.id === state.playerTeamId);
      if (!team) throw new Error("Equipe não encontrada.");
      const offer = state.sponsorOffers.find((o) => o.id === args.offerId);
      if (!offer) throw new Error("Essa proposta não está mais disponível.");
      state.sponsorOffers = state.sponsorOffers.filter((o) => o.id !== offer.id);
      state.log.unshift(`A proposta da ${offer.company} foi recusada.`);
      const exclude = [...state.activeSponsors.map((s) => s.company), ...state.sponsorOffers.map((o) => o.company)];
      state.sponsorOffers.push(...generateSponsorOffers(team, state.season, exclude, 1));
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  terminateSponsor: defineAction({
    description: "Encerra antecipadamente o contrato com um patrocinador ativo, pagando multa de 25% do valor anual.",
    request: z.object({ sponsorId: z.string().min(1).max(90) }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const team = state.teams.find((t) => t.id === state.playerTeamId);
      if (!team) throw new Error("Equipe não encontrada.");
      const sponsor = state.activeSponsors.find((s) => s.id === args.sponsorId);
      if (!sponsor) throw new Error("Patrocinador não encontrado.");
      const penalty = Math.round(sponsor.annualValue * 0.25 * 10) / 10;
      if (team.budget < penalty) throw new Error(`Caixa insuficiente: a multa de rescisão é US$ ${penalty.toFixed(1)} mi.`);
      team.budget = Math.round((team.budget - penalty) * 10) / 10;
      state.activeSponsors = state.activeSponsors.filter((s) => s.id !== sponsor.id);
      delete state.sponsorPlacements[sponsor.id];
      state.finances.unshift({ label: `Rescisão de patrocínio — ${sponsor.company}`, amount: -penalty, round: (state.calendar[state.round]?.round ?? state.calendar.length), season: state.season });
      state.log.unshift(`Contrato com a ${sponsor.company} encerrado antecipadamente. Multa: US$ ${penalty.toFixed(1)} mi.`);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  seekSponsors: defineAction({
    description: "A equipe comercial busca uma nova empresa interessada em patrocinar a equipe (custo de prospecção).",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const team = state.teams.find((t) => t.id === state.playerTeamId);
      if (!team) throw new Error("Equipe não encontrada.");
      if (state.sponsorOffers.length >= MAX_SPONSOR_OFFERS) throw new Error(`Você já tem ${MAX_SPONSOR_OFFERS} propostas na mesa. Aceite ou recuse alguma antes de buscar mais.`);
      if (team.budget < SEEK_SPONSOR_COST) throw new Error(`Caixa insuficiente: a prospecção comercial custa US$ ${SEEK_SPONSOR_COST.toFixed(1)} mi.`);
      const exclude = [...state.activeSponsors.map((s) => s.company), ...state.sponsorOffers.map((o) => o.company)];
      const fresh = generateSponsorOffers(team, state.season, exclude, 1, sponsorPrestigeForPosition(8));
      if (!fresh.length) throw new Error("Nenhuma empresa nova se interessou no momento. Tente de novo mais tarde.");
      team.budget = Math.round((team.budget - SEEK_SPONSOR_COST) * 10) / 10;
      state.sponsorOffers.push(...fresh);
      state.finances.unshift({ label: "Prospecção comercial de patrocínios", amount: -SEEK_SPONSOR_COST, round: (state.calendar[state.round]?.round ?? state.calendar.length), season: state.season });
      state.log.unshift(`Nova proposta de patrocínio na mesa: ${fresh[0]!.company} (${fresh[0]!.annualValue.toFixed(1)} mi/temporada).`);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  addCustomRace: defineAction({
    description: "Cria um Grande Prêmio personalizado do usuário (nome, país, circuito, tipo de pista e voltas realistas) e o inclui no fim do calendário desta e das próximas temporadas.",
    request: z.object({
      gp: z.string().trim().min(3).max(44),
      circuit: z.string().trim().min(2).max(50),
      country: z.string().trim().min(2).max(40),
      type: z.enum(["downforce", "highspeed", "balanced", "street"]),
      laps: z.number().int().min(20).max(250),
      circuitLengthKm: z.number().min(1.5).max(25).nullable(),
    }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      if ((state.customRaces ?? []).length >= MAX_CUSTOM_RACES) throw new Error(`Você já criou ${MAX_CUSTOM_RACES} GPs personalizados (o máximo). Remova um para criar outro.`);
      if (state.calendar.some((r) => r.gp.toLowerCase() === args.gp.toLowerCase())) throw new Error("Já existe um GP com esse nome no calendário.");
      if (args.circuitLengthKm) {
        const distance = Math.round(args.laps * args.circuitLengthKm);
        if (distance < 200 || distance > 900) throw new Error(`Distância total de ${distance} km não é realista para um GP. Ajuste as voltas: com um circuito de ${args.circuitLengthKm} km, o realista é perto de 305 km de corrida.`);
      }
      const id = `custom-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
      const race = { id, gp: args.gp, circuit: args.circuit, country: args.country, type: args.type, laps: args.laps, circuitLengthKm: args.circuitLengthKm };
      state.customRaces = [...(state.customRaces ?? []), race];
      state.calendar = [...state.calendar, { round: state.calendar.length + 1, gp: race.gp, circuit: race.circuit, country: race.country, type: race.type, laps: race.laps, customId: id, lengthKm: args.circuitLengthKm ?? undefined }];
      state.log.unshift(`GP criado por você entrou no calendário: ${race.gp} (${race.circuit}, ${race.country}) — ${race.laps} voltas, etapa ${state.calendar.length} desta temporada e das próximas.`);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  removeCustomRace: defineAction({
    description: "Remove um Grande Prêmio criado pelo usuário do calendário (das próximas temporadas e, se ainda não foi disputado, também desta).",
    request: z.object({ customId: z.string().min(1).max(80) }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const race = (state.customRaces ?? []).find((r) => r.id === args.customId);
      if (!race) throw new Error("GP personalizado não encontrado.");
      state.customRaces = state.customRaces.filter((r) => r.id !== args.customId);
      const idx = state.calendar.findIndex((r) => r.customId === args.customId);
      if (idx >= 0 && idx >= state.round) {
        state.calendar = state.calendar.filter((r) => r.customId !== args.customId).map((r, i) => ({ ...r, round: i + 1 }));
        state.log.unshift(`${race.gp} foi removido do calendário.`);
      } else {
        state.log.unshift(`${race.gp} sai do calendário a partir da próxima temporada (nesta, a etapa já faz parte do campeonato).`);
      }
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  updateLivery: defineAction({
    description: "Atualiza as cores da pintura (livery) do carro da equipe do jogador: cor principal, secundária e de destaque.",
    request: z.object({
      primary: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
      secondary: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
      accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
    }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      state.livery = { primary: args.primary, secondary: args.secondary, accent: args.accent };
      state.log.unshift(`Nova pintura do carro aplicada: base ${args.primary}, detalhes ${args.secondary}, destaque ${args.accent}. Veja na aba Pintura do carro.`);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  setSponsorPlacement: defineAction({
    description: "Define onde a marca de um patrocinador ativo aparece no carro (lateral, tampa do motor, asas, bico, halo) ou a retira do carro.",
    request: z.object({
      sponsorId: z.string().min(1).max(90),
      placement: z.enum(["sidepod", "nose", "rearwing", "halo", "frontwing", "enginecover", "none"]),
    }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const sponsor = state.activeSponsors.find((s) => s.id === args.sponsorId);
      if (!sponsor) throw new Error("Patrocinador não encontrado.");
      if (args.placement !== "none") {
        // Um lugar, uma marca: quem ocupava o espaço sai do carro
        for (const [id, p] of Object.entries(state.sponsorPlacements)) {
          if (p === args.placement && id !== sponsor.id) delete state.sponsorPlacements[id];
        }
        state.sponsorPlacements[sponsor.id] = args.placement;
      } else {
        delete state.sponsorPlacements[sponsor.id];
      }
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  changeEngineSupplier: defineAction({
    description: "Troca a fabricante de motor da equipe do jogador, pagando a taxa anual da nova fornecedora; a potência dela vira o atributo Motor do carro.",
    request: z.object({ engineSupplierId: z.string().min(1).max(40) }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const team = state.teams.find((t) => t.id === state.playerTeamId);
      if (!team) throw new Error("Equipe não encontrada.");
      const supplier = ENGINE_SUPPLIERS.find((e) => e.id === args.engineSupplierId);
      if (!supplier) throw new Error("Fabricante de motor inválida.");
      if (team.engineSupplier === supplier.name) throw new Error("Sua equipe já usa essa fabricante de motor.");
      if (team.budget < supplier.fee) throw new Error(`Caixa insuficiente: o contrato com a ${supplier.name} custa US$ ${supplier.fee.toFixed(1)} mi.`);
      team.budget = Math.round((team.budget - supplier.fee) * 10) / 10;
      team.engineSupplier = supplier.name;
      team.car.engine = supplier.power;
      state.finances.unshift({ label: `Novo contrato de motor — ${supplier.name}`, amount: -supplier.fee, round: (state.calendar[state.round]?.round ?? state.calendar.length), season: state.season });
      state.log.unshift(`Novo motor na ${team.name}: ${supplier.name} (potência ${supplier.power}). Contrato: US$ ${supplier.fee.toFixed(1)} mi.`);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  changeTireBrand: defineAction({
    description: "Troca a marca de pneus da equipe do jogador (taxa de troca), atualizando aderência e durabilidade dos compostos.",
    request: z.object({ tireBrandId: z.string().min(1).max(40) }),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      const team = state.teams.find((t) => t.id === state.playerTeamId);
      if (!team) throw new Error("Equipe não encontrada.");
      const brand = TIRE_BRANDS.find((t) => t.id === args.tireBrandId);
      if (!brand) throw new Error("Marca de pneus inválida.");
      if (team.tireBrand === brand.name) throw new Error("Sua equipe já usa essa marca de pneus.");
      const fee = 1.5;
      if (team.budget < fee) throw new Error(`Caixa insuficiente: a troca de pneus custa US$ ${fee.toFixed(1)} mi.`);
      team.budget = Math.round((team.budget - fee) * 10) / 10;
      team.tireBrand = brand.name;
      team.tireGrip = brand.grip;
      team.tireDurability = brand.durability;
      state.finances.unshift({ label: `Troca de pneus — ${brand.name}`, amount: -fee, round: (state.calendar[state.round]?.round ?? state.calendar.length), season: state.season });
      state.log.unshift(`Pneus novos na ${team.name}: ${brand.name} (aderência ${brand.grip}, durabilidade ${brand.durability}).`);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),

  nextSeason: defineAction({
    description: "Encerra a temporada, registra os campeões, paga o prêmio de construtores e prepara a temporada seguinte: pilotos envelhecem, veteranos podem se aposentar de vez, os melhores da F2/F3 sobem e uma nova geração de novatos fictícios (nomes inventados, nacionalidades variadas) entra na Fórmula 3, com o resumo da virada guardado para exibição.",
    request: z.object({}),
    response: stateResponse,
    async handler(ctx, args) {
      const state = await loadOpenState(ctx);
      if (!state) throw new Error("Nenhuma carreira em andamento.");
      if (state.round < state.calendar.length) throw new Error("A temporada ainda não terminou.");
      advanceSeason(state);
      await saveOpenState(ctx, state);
      return { state };
    },
  }),
} satisfies ActionsModule;
