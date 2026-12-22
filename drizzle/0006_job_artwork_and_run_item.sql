ALTER TABLE "order_item" ADD COLUMN "artwork_scene" jsonb;--> statement-breakpoint
ALTER TABLE "output_run" ADD COLUMN "item_id" uuid;--> statement-breakpoint
ALTER TABLE "output_run" ADD CONSTRAINT "output_run_item_id_order_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."order_item"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "output_run_item_idx" ON "output_run" USING btree ("item_id");