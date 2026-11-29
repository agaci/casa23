CREATE TABLE "avaliacoes" (
	"id" serial PRIMARY KEY NOT NULL,
	"autor" text NOT NULL,
	"texto" text NOT NULL,
	"origem" text NOT NULL,
	"dia" date NOT NULL,
	"idioma" "idioma" DEFAULT 'pt' NOT NULL,
	"visivel" boolean DEFAULT true NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contas" (
	"id" text PRIMARY KEY NOT NULL,
	"conta_id" text NOT NULL,
	"fornecedor" text NOT NULL,
	"utilizador_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expira_em" timestamp with time zone,
	"refresh_token_expira_em" timestamp with time zone,
	"ambito" text,
	"palavra_passe" text,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dois_factores" (
	"id" text PRIMARY KEY NOT NULL,
	"segredo" text NOT NULL,
	"codigos_recuperacao" text NOT NULL,
	"utilizador_id" text NOT NULL,
	"verificado" boolean DEFAULT true,
	"tentativas_falhadas" integer DEFAULT 0,
	"bloqueado_ate" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sessoes" (
	"id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"utilizador_id" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"ip" text,
	"navegador" text,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessoes_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "utilizadores" (
	"id" text PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"email_verificado" boolean DEFAULT false NOT NULL,
	"imagem" text,
	"dois_factores_activo" boolean DEFAULT false,
	"perfil" text DEFAULT 'proprietario',
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "utilizadores_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verificacoes" (
	"id" text PRIMARY KEY NOT NULL,
	"identificador" text NOT NULL,
	"valor" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizada_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "rnal" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "litigios_nome" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "litigios_url" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "airbnb_por_actualizar" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contas" ADD CONSTRAINT "contas_utilizador_id_utilizadores_id_fk" FOREIGN KEY ("utilizador_id") REFERENCES "public"."utilizadores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dois_factores" ADD CONSTRAINT "dois_factores_utilizador_id_utilizadores_id_fk" FOREIGN KEY ("utilizador_id") REFERENCES "public"."utilizadores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessoes" ADD CONSTRAINT "sessoes_utilizador_id_utilizadores_id_fk" FOREIGN KEY ("utilizador_id") REFERENCES "public"."utilizadores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contas_utilizador" ON "contas" USING btree ("utilizador_id");--> statement-breakpoint
CREATE INDEX "dois_factores_utilizador" ON "dois_factores" USING btree ("utilizador_id");--> statement-breakpoint
CREATE INDEX "dois_factores_segredo" ON "dois_factores" USING btree ("segredo");--> statement-breakpoint
CREATE INDEX "sessoes_utilizador" ON "sessoes" USING btree ("utilizador_id");--> statement-breakpoint
CREATE INDEX "verificacoes_identificador" ON "verificacoes" USING btree ("identificador");