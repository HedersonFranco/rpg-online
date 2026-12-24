-- Quinta edição (docs/DND.md): só acrescenta tabelas, colunas e o valor do enum; a única troca é o CHECK do token.
-- CreateEnum
CREATE TYPE "ClasseDnd" AS ENUM ('BARBARO', 'BARDO', 'BRUXO', 'CLERIGO', 'DRUIDA', 'FEITICEIRO', 'GUERREIRO', 'LADINO', 'MAGO', 'MONGE', 'PALADINO', 'PATRULHEIRO');

-- CreateEnum
CREATE TYPE "TipoArmaduraDnd" AS ENUM ('NENHUMA', 'LEVE', 'MEDIA', 'PESADA');

-- CreateEnum
CREATE TYPE "TipoEntradaDnd" AS ENUM ('MAGIA', 'CARACTERISTICA', 'TALENTO', 'ITEM');

-- CreateEnum
CREATE TYPE "EscolaDnd" AS ENUM ('ABJURACAO', 'ADIVINHACAO', 'CONJURACAO', 'ENCANTAMENTO', 'EVOCACAO', 'ILUSAO', 'NECROMANCIA', 'TRANSMUTACAO');

-- CreateEnum
CREATE TYPE "TipoArmaDnd" AS ENUM ('CORPO_A_CORPO', 'DISTANCIA');

-- AlterEnum
ALTER TYPE "Sistema" ADD VALUE 'DND_2024';

-- AlterTable
ALTER TABLE "Npc" ADD COLUMN     "ca" INTEGER;

-- AlterTable
ALTER TABLE "Token" ADD COLUMN     "fichaDndId" TEXT;

-- CreateTable
CREATE TABLE "FichaDnd" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "salaId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "especie" TEXT NOT NULL,
    "antecedente" TEXT NOT NULL,
    "for" INTEGER NOT NULL,
    "des" INTEGER NOT NULL,
    "con" INTEGER NOT NULL,
    "int" INTEGER NOT NULL,
    "sab" INTEGER NOT NULL,
    "car" INTEGER NOT NULL,
    "pv_atual" INTEGER NOT NULL,
    "pv_maximo_cache" INTEGER NOT NULL,
    "pv_ajuste" INTEGER NOT NULL DEFAULT 0,
    "pv_temp" INTEGER NOT NULL DEFAULT 0,
    "tipoArmadura" "TipoArmaduraDnd" NOT NULL DEFAULT 'NENHUMA',
    "armaduraBase" INTEGER NOT NULL DEFAULT 10,
    "escudo" BOOLEAN NOT NULL DEFAULT false,
    "ca_bonus" INTEGER NOT NULL DEFAULT 0,
    "iniciativa_bonus" INTEGER NOT NULL DEFAULT 0,
    "deslocamento" DOUBLE PRECISION NOT NULL DEFAULT 9,
    "inspiracao" BOOLEAN NOT NULL DEFAULT false,
    "exaustao" INTEGER NOT NULL DEFAULT 0,
    "morteSucessos" INTEGER NOT NULL DEFAULT 0,
    "morteFalhas" INTEGER NOT NULL DEFAULT 0,
    "condicoes" TEXT[],
    "proficiencias" TEXT[],
    "especializacoes" TEXT[],
    "salvaguardasExtras" TEXT[],
    "espacosGastos" INTEGER[] DEFAULT ARRAY[0, 0, 0, 0, 0, 0, 0, 0, 0]::INTEGER[],
    "pactoGastos" INTEGER NOT NULL DEFAULT 0,
    "inventario" TEXT,
    "avatarUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FichaDnd_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FichaDndClasse" (
    "id" TEXT NOT NULL,
    "fichaId" TEXT NOT NULL,
    "classe" "ClasseDnd" NOT NULL,
    "nivel" INTEGER NOT NULL,
    "subclasse" TEXT NOT NULL DEFAULT '',
    "ordem" INTEGER NOT NULL,
    "dadosVidaGastos" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FichaDndClasse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FichaDndEntrada" (
    "id" TEXT NOT NULL,
    "fichaId" TEXT NOT NULL,
    "tipo" "TipoEntradaDnd" NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT NOT NULL DEFAULT '',
    "favorito" BOOLEAN NOT NULL DEFAULT false,
    "circulo" INTEGER,
    "escola" "EscolaDnd",
    "classe" "ClasseDnd",
    "preparada" BOOLEAN NOT NULL DEFAULT false,
    "concentracao" BOOLEAN NOT NULL DEFAULT false,
    "ritual" BOOLEAN NOT NULL DEFAULT false,
    "quantidade" INTEGER,
    "sintonizado" BOOLEAN NOT NULL DEFAULT false,
    "tipoArma" "TipoArmaDnd",
    "dano" TEXT,
    "danoExtra" TEXT,
    "acuidade" BOOLEAN NOT NULL DEFAULT false,
    "proficiente" BOOLEAN NOT NULL DEFAULT false,
    "bonusMagico" INTEGER,
    "margemCritico" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FichaDndEntrada_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FichaDnd_salaId_idx" ON "FichaDnd"("salaId");

-- CreateIndex
CREATE UNIQUE INDEX "FichaDndClasse_fichaId_classe_key" ON "FichaDndClasse"("fichaId", "classe");

-- CreateIndex
CREATE INDEX "FichaDndEntrada_fichaId_tipo_idx" ON "FichaDndEntrada"("fichaId", "tipo");

-- AddForeignKey
ALTER TABLE "Token" ADD CONSTRAINT "Token_fichaDndId_fkey" FOREIGN KEY ("fichaDndId") REFERENCES "FichaDnd"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FichaDnd" ADD CONSTRAINT "FichaDnd_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FichaDnd" ADD CONSTRAINT "FichaDnd_salaId_fkey" FOREIGN KEY ("salaId") REFERENCES "Sala"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FichaDndClasse" ADD CONSTRAINT "FichaDndClasse_fichaId_fkey" FOREIGN KEY ("fichaId") REFERENCES "FichaDnd"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FichaDndEntrada" ADD CONSTRAINT "FichaDndEntrada_fichaId_fkey" FOREIGN KEY ("fichaId") REFERENCES "FichaDnd"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Token segue com no máximo um vínculo; agora são quatro possíveis.
ALTER TABLE "Token" DROP CONSTRAINT "token_um_vinculo";
ALTER TABLE "Token" ADD CONSTRAINT "token_um_vinculo" CHECK (num_nonnulls("fichaId", "fichaDndId", "npcId", "montariaId") <= 1);
