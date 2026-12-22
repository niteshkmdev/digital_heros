CREATE TYPE "public"."output_item_status" AS ENUM('pending', 'processing', 'ok', 'attention', 'failed');--> statement-breakpoint
CREATE TABLE "output_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"row_index" integer,
	"status" "output_item_status" DEFAULT 'pending' NOT NULL,
	"issue" text,
	"pdf_file_id" uuid,
	"png_file_id" uuid,
	"claimed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "output_item_row" UNIQUE("run_id","row_index")
);
--> statement-breakpoint
ALTER TABLE "output_item" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "output_run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"design_id" uuid,
	"created_by" text,
	"ref" text NOT NULL,
	"product_slug" text NOT NULL,
	"formats" text[] NOT NULL,
	"dpi" integer NOT NULL,
	"scene" jsonb NOT NULL,
	"csv_file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "output_run" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "output_item" ADD CONSTRAINT "output_item_run_id_output_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."output_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "output_item" ADD CONSTRAINT "output_item_pdf_file_id_file_id_fk" FOREIGN KEY ("pdf_file_id") REFERENCES "public"."file"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "output_item" ADD CONSTRAINT "output_item_png_file_id_file_id_fk" FOREIGN KEY ("png_file_id") REFERENCES "public"."file"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "output_run" ADD CONSTRAINT "output_run_design_id_design_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."design"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "output_run" ADD CONSTRAINT "output_run_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "output_run" ADD CONSTRAINT "output_run_csv_file_id_file_id_fk" FOREIGN KEY ("csv_file_id") REFERENCES "public"."file"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "output_item_run_idx" ON "output_item" USING btree ("run_id","status");--> statement-breakpoint
CREATE INDEX "output_run_design_idx" ON "output_run" USING btree ("design_id");