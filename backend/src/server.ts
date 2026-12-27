import { EventEmitter } from "node:events";
import { createServer, type Server } from "node:http";
import type { Duplex } from "node:stream";
import { setTimeout as esperar } from "node:timers/promises";
import express from "express";
import cors from "cors";
import { ExpressPeerServer } from "peer";
import { exigirDatabaseUrl, lerCorsOrigin, lerTrustProxy } from "./lib/ambiente.js";
import { prisma } from "./lib/prisma.js";
import { usuarioRoutes } from "./modules/usuario/usuario.routes.js";
import { salaRoutes } from "./modules/sala/sala.routes.js";
import { fichaRoutes } from "./modules/ficha/ficha.routes.js";
import { fichaDndRoutes } from "./modules/fichaDnd/fichaDnd.routes.js";
import { npcRoutes } from "./modules/npc/npc.routes.js";
import { pastaRoutes } from "./modules/pasta/pasta.routes.js";
import { mapaRoutes, tokenRoutes } from "./modules/mapa/mapa.routes.js";
import { montariaRoutes } from "./modules/montaria/montaria.routes.js";
import { rtcRoutes } from "./modules/rtc/rtc.routes.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import { iniciarSocket } from "./sockets/io.js";
import { PASTA_UPLOADS } from "./lib/armazenamento.js";

exigirDatabaseUrl(process.env);
const origin = lerCorsOrigin(process.env);

const app = express();
// Não anunciar a tecnologia do servidor em toda resposta.
app.disable("x-powered-by");
app.set("trust proxy", lerTrustProxy(process.env));
const httpServer = createServer(app);

app.use(cors({ origin }));
app.use(express.json());

// Banco que não responde em 3s conta como fora: sem o prazo, quem monitora ficaria esperando junto.
app.get("/health", async (_req, res) => {
  const prazo = esperar(3000, null, { ref: false }).then(() => Promise.reject(new Error("banco não respondeu")));
  try {
    await Promise.race([prisma.$queryRaw`SELECT 1`, prazo]);
    res.json({ status: "ok" });
  } catch {
    res.status(503).json({ status: "banco fora do ar" });
  }
});

// nosniff: o navegador nunca trata um arquivo enviado como outra coisa além do tipo servido.
// Cache longo: o nome é um UUID e o conteúdo dele nunca muda (trocar a imagem cria outro arquivo).
app.use(
  "/uploads",
  express.static(PASTA_UPLOADS, {
    maxAge: "1y",
    immutable: true,
    setHeaders: (res) => res.setHeader("X-Content-Type-Options", "nosniff"),
  }),
);

// Sinalização do WebRTC (PeerJS) no próprio servidor — não depende do servidor público do PeerJS.
// O PeerJS usa a lib `ws`, que responde 400 pra QUALQUER upgrade de WebSocket fora
// do caminho dela — isso derrubava o Socket.IO. Então ele recebe um emissor
// intermediário e só os upgrades de /peerjs são repassados.
const upgradesPeerJs = new EventEmitter();
const websockets = new Set<Duplex>(); // do Socket.IO e do PeerJS, para o encerramento
httpServer.on("upgrade", (req, socket, head) => {
  websockets.add(socket);
  socket.once("close", () => websockets.delete(socket));
  if (req.url?.startsWith("/peerjs")) upgradesPeerJs.emit("upgrade", req, socket, head);
});
const peerServer = ExpressPeerServer(upgradesPeerJs as unknown as Server, { path: "/", corsOptions: { origin } });
// O PeerJS repassa erros de conexão (ex.: mensagem que não é JSON) como evento "error";
// sem ouvinte, esse emit lança e derruba o processo inteiro.
peerServer.on("error", (erro) => console.error("PeerJS:", erro));
app.use("/peerjs", peerServer);

app.use("/auth", usuarioRoutes);
app.use("/salas", salaRoutes);
app.use("/fichas", fichaRoutes);
app.use("/fichas-dnd", fichaDndRoutes);
app.use("/npcs", npcRoutes);
app.use("/pastas", pastaRoutes);
app.use("/mapas", mapaRoutes);
app.use("/tokens", tokenRoutes);
app.use("/montarias", montariaRoutes);
app.use("/rtc", rtcRoutes);

app.use(errorHandler);

const PORT = process.env.PORT || 3333;

const io = iniciarSocket(httpServer, origin);

httpServer.listen(PORT, () => {
  console.log(`Backend rodando na porta ${PORT}`);
});

// Encerramento limpo (docker stop, Ctrl+C): os pedidos em andamento terminam antes de o banco fechar.
let encerrando = false;
async function encerrar() {
  if (encerrando) return;
  encerrando = true;
  setTimeout(() => {
    console.error("Encerramento passou de 10 s; saindo assim mesmo.");
    process.exit(1);
  }, 10_000);
  // io.close() também fecha o httpServer, que só termina quando a última conexão cai. Os WebSockets são
  // derrubados aqui porque o PeerJS não tem como ser fechado, e porque um cliente sem rede levaria até
  // 30 s para responder ao fechamento. Do outro lado é uma queda comum: o cliente reconecta sozinho.
  const fechado = io.close();
  for (const socket of websockets) socket.destroy();
  // Conexão que estava ocupada na hora do sinal ficaria mais 6 s aberta (keep-alive) depois de responder.
  setInterval(() => httpServer.closeIdleConnections(), 200);
  await fechado;
  await prisma.$disconnect();
  process.exit(0); // os temporizadores do PeerJS manteriam o processo vivo
}
process.on("SIGTERM", encerrar);
process.on("SIGINT", encerrar);
