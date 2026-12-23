CREATE TABLE "api_limit" (
	"key" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone DEFAULT now() NOT NULL,
	"count" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "api_limit" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "api_limit_window_idx" ON "api_limit" USING btree ("window_start");