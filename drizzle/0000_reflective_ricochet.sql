CREATE TYPE "public"."file_purpose" AS ENUM('artwork', 'logo', 'csv', 'proof', 'output', 'invoice', 'avatar', 'template_background');--> statement-breakpoint
CREATE TYPE "public"."file_status" AS ENUM('pending', 'ready', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."fit_mode" AS ENUM('shrink', 'none');--> statement-breakpoint
CREATE TYPE "public"."job_flag" AS ENUM('none', 'on_hold', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."job_stage" AS ENUM('quote', 'order', 'artwork', 'proof', 'production', 'completed');--> statement-breakpoint
CREATE TYPE "public"."option_type" AS ENUM('choice', 'toggle', 'text', 'number', 'file');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('quote', 'paid', 'cancelled', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('created', 'authorized', 'captured', 'failed', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."placeholder_kind" AS ENUM('text', 'image');--> statement-breakpoint
CREATE TYPE "public"."price_mode" AS ENUM('none', 'unit', 'area', 'mult', 'order');--> statement-breakpoint
CREATE TYPE "public"."product_status" AS ENUM('draft', 'live', 'archived');--> statement-breakpoint
CREATE TYPE "public"."proof_decision_kind" AS ENUM('approved', 'changes_requested', 'forced_approval');--> statement-breakpoint
CREATE TYPE "public"."proof_status" AS ENUM('pending', 'approved', 'changes_requested', 'superseded');--> statement-breakpoint
CREATE TYPE "public"."sizing_mode" AS ENUM('free', 'preset', 'fixed');--> statement-breakpoint
CREATE TYPE "public"."template_shape" AS ENUM('rect', 'round', 'oval');--> statement-breakpoint
CREATE TYPE "public"."text_align" AS ENUM('left', 'center', 'right');--> statement-breakpoint
CREATE SEQUENCE "public"."invoice_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 301 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."order_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 2001 CACHE 1;--> statement-breakpoint
CREATE TABLE "role" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "role_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "role" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "role_permission" (
	"role_key" text NOT NULL,
	"permission" text NOT NULL,
	CONSTRAINT "role_permission_role_key_permission_pk" PRIMARY KEY("role_key","permission")
);
--> statement-breakpoint
ALTER TABLE "role_permission" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"impersonated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "session" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"phone" text,
	"role" text DEFAULT 'customer' NOT NULL,
	"is_owner" boolean DEFAULT false NOT NULL,
	"banned" boolean DEFAULT false NOT NULL,
	"ban_reason" text,
	"ban_expires" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "user" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "verification" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "division" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"icon" text DEFAULT 'package' NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "division_slug_unique" UNIQUE("slug"),
	CONSTRAINT "division_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "division" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "option_value" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"option_id" uuid NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"price_mode" "price_mode" DEFAULT 'none' NOT NULL,
	"amount" integer DEFAULT 0 NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "option_value_code" UNIQUE("option_id","code"),
	CONSTRAINT "option_value_multiplier" CHECK ("option_value"."price_mode" <> 'mult' or "option_value"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "option_value" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "product" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"division_id" uuid NOT NULL,
	"name" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"status" "product_status" DEFAULT 'draft' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"art_key" text,
	"sort" integer DEFAULT 0 NOT NULL,
	"sizing_mode" "sizing_mode" NOT NULL,
	"min_width_mm" integer,
	"min_height_mm" integer,
	"max_width_mm" integer,
	"max_height_mm" integer,
	"default_width_mm" integer,
	"default_height_mm" integer,
	"allow_swap" boolean DEFAULT false NOT NULL,
	"fixed_width_mm" integer,
	"fixed_height_mm" integer,
	"bleed_mm" integer DEFAULT 3 NOT NULL,
	"safe_mm" integer DEFAULT 5 NOT NULL,
	"dpi" integer DEFAULT 300 NOT NULL,
	"route_designer" boolean DEFAULT true NOT NULL,
	"route_upload" boolean DEFAULT true NOT NULL,
	"route_csv" boolean DEFAULT false NOT NULL,
	"base_paise" integer DEFAULT 0 NOT NULL,
	"area_rate_paise" integer DEFAULT 0 NOT NULL,
	"setup_paise" integer DEFAULT 0 NOT NULL,
	"min_order_paise" integer DEFAULT 0 NOT NULL,
	"tax_class_id" uuid NOT NULL,
	"qty_min" integer DEFAULT 1 NOT NULL,
	"qty_max" integer DEFAULT 10000 NOT NULL,
	"qty_step" integer DEFAULT 1 NOT NULL,
	"qty_default" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_slug_unique" UNIQUE("slug"),
	CONSTRAINT "product_qty" CHECK ("product"."qty_min" >= 1 and "product"."qty_max" >= "product"."qty_min" and "product"."qty_step" >= 1 and "product"."qty_default" between "product"."qty_min" and "product"."qty_max"),
	CONSTRAINT "product_money" CHECK ("product"."base_paise" >= 0 and "product"."area_rate_paise" >= 0 and "product"."setup_paise" >= 0 and "product"."min_order_paise" >= 0),
	CONSTRAINT "product_print" CHECK ("product"."bleed_mm" >= 0 and "product"."safe_mm" >= 0 and "product"."dpi" between 72 and 2400),
	CONSTRAINT "product_sizing" CHECK (("product"."sizing_mode" <> 'free' or ("product"."min_width_mm" > 0 and "product"."min_height_mm" > 0 and "product"."max_width_mm" >= "product"."min_width_mm" and "product"."max_height_mm" >= "product"."min_height_mm"
        and "product"."default_width_mm" between "product"."min_width_mm" and "product"."max_width_mm" and "product"."default_height_mm" between "product"."min_height_mm" and "product"."max_height_mm"))
      and ("product"."sizing_mode" <> 'fixed' or ("product"."fixed_width_mm" > 0 and "product"."fixed_height_mm" > 0)))
);
--> statement-breakpoint
ALTER TABLE "product" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "product_option" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"type" "option_type" NOT NULL,
	"help" text DEFAULT '' NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"min_value" integer,
	"max_value" integer,
	"default_value" integer,
	"max_length" integer,
	"price_mode" "price_mode" DEFAULT 'none' NOT NULL,
	"amount" integer DEFAULT 0 NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "product_option_key" UNIQUE("product_id","key")
);
--> statement-breakpoint
ALTER TABLE "product_option" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "quantity_tier" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"min_qty" integer NOT NULL,
	"discount_bp" integer NOT NULL,
	CONSTRAINT "quantity_tier_min" UNIQUE("product_id","min_qty"),
	CONSTRAINT "quantity_tier_values" CHECK ("quantity_tier"."min_qty" >= 1 and "quantity_tier"."discount_bp" between 0 and 9999)
);
--> statement-breakpoint
ALTER TABLE "quantity_tier" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "size_preset" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"width_mm" integer NOT NULL,
	"height_mm" integer NOT NULL,
	"price_mode" "price_mode" DEFAULT 'none' NOT NULL,
	"amount" integer DEFAULT 0 NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "size_preset_code" UNIQUE("product_id","code"),
	CONSTRAINT "size_preset_size" CHECK ("size_preset"."width_mm" > 0 and "size_preset"."height_mm" > 0)
);
--> statement-breakpoint
ALTER TABLE "size_preset" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tax_class" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"label" text NOT NULL,
	"rate_bp" integer NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tax_class_name_unique" UNIQUE("name"),
	CONSTRAINT "tax_class_rate" CHECK ("tax_class"."rate_bp" between 0 and 10000)
);
--> statement-breakpoint
ALTER TABLE "tax_class" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "template" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"status" "product_status" DEFAULT 'draft' NOT NULL,
	"size_preset_id" uuid,
	"width_mm" integer NOT NULL,
	"height_mm" integer NOT NULL,
	"shape" "template_shape" DEFAULT 'rect' NOT NULL,
	"corner_mm" real DEFAULT 0 NOT NULL,
	"bleed_mm" integer,
	"safe_mm" integer,
	"background_file_id" uuid,
	"scene" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "template_slug" UNIQUE("product_id","slug"),
	CONSTRAINT "template_size" CHECK ("template"."width_mm" > 0 and "template"."height_mm" > 0)
);
--> statement-breakpoint
ALTER TABLE "template" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "template_placeholder" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" uuid NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"kind" "placeholder_kind" DEFAULT 'text' NOT NULL,
	"default_text" text DEFAULT '' NOT NULL,
	"x_mm" real NOT NULL,
	"y_mm" real NOT NULL,
	"width_mm" real NOT NULL,
	"height_mm" real NOT NULL,
	"rotation_deg" real DEFAULT 0 NOT NULL,
	"font_family" text DEFAULT 'Jost' NOT NULL,
	"font_weight" integer DEFAULT 600 NOT NULL,
	"size_pt" real NOT NULL,
	"min_pt" real NOT NULL,
	"max_pt" real NOT NULL,
	"tracking_em" real DEFAULT 0 NOT NULL,
	"align" text_align DEFAULT 'center' NOT NULL,
	"colour" text DEFAULT '#171E2F' NOT NULL,
	"fit" "fit_mode" DEFAULT 'shrink' NOT NULL,
	"csv_column" text,
	"locked" boolean DEFAULT false NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "template_placeholder_key" UNIQUE("template_id","key"),
	CONSTRAINT "template_placeholder_box" CHECK ("template_placeholder"."width_mm" > 0 and "template_placeholder"."height_mm" > 0),
	CONSTRAINT "template_placeholder_sizes" CHECK ("template_placeholder"."min_pt" > 0 and "template_placeholder"."min_pt" <= "template_placeholder"."size_pt" and "template_placeholder"."size_pt" <= "template_placeholder"."max_pt")
);
--> statement-breakpoint
ALTER TABLE "template_placeholder" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
ALTER TABLE "setting" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "settings_list" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "settings_list_key_unique" UNIQUE("key")
);
--> statement-breakpoint
ALTER TABLE "settings_list" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "settings_list_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_id" uuid NOT NULL,
	"label" text NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "settings_list_item_label" UNIQUE("list_id","label")
);
--> statement-breakpoint
ALTER TABLE "settings_list_item" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text,
	"purpose" "file_purpose" NOT NULL,
	"status" "file_status" DEFAULT 'pending' NOT NULL,
	"object_key" text NOT NULL,
	"original_name" text NOT NULL,
	"slug_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"checksum" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ready_at" timestamp with time zone,
	CONSTRAINT "file_objectKey_unique" UNIQUE("object_key"),
	CONSTRAINT "file_size" CHECK ("file"."size_bytes" >= 0)
);
--> statement-breakpoint
ALTER TABLE "file" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "design" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"product_id" uuid NOT NULL,
	"template_id" uuid,
	"name" text NOT NULL,
	"scene" jsonb NOT NULL,
	"selection" jsonb NOT NULL,
	"preview_file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "design" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "invoice" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"number" text DEFAULT 'INV-' || lpad(nextval('invoice_number_seq')::text, 4, '0') NOT NULL,
	"subtotal_paise" bigint NOT NULL,
	"tax_paise" bigint NOT NULL,
	"total_paise" bigint NOT NULL,
	"file_id" uuid,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_orderId_unique" UNIQUE("order_id"),
	CONSTRAINT "invoice_number_unique" UNIQUE("number")
);
--> statement-breakpoint
ALTER TABLE "invoice" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"from_stage" "job_stage",
	"to_stage" "job_stage",
	"flag" "job_flag",
	"forced" boolean DEFAULT false NOT NULL,
	"reason" text,
	"actor_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_event_reason" CHECK (not "job_event"."forced" or length(trim(coalesce("job_event"."reason", ''))) > 0)
);
--> statement-breakpoint
ALTER TABLE "job_event" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "order" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" text DEFAULT 'PH-' || nextval('order_number_seq') NOT NULL,
	"customer_id" text NOT NULL,
	"status" "order_status" DEFAULT 'quote' NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"subtotal_paise" bigint NOT NULL,
	"tax_paise" bigint NOT NULL,
	"total_paise" bigint NOT NULL,
	"email" text NOT NULL,
	"delivery" jsonb NOT NULL,
	"gstin" text,
	"paid_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_number_unique" UNIQUE("number"),
	CONSTRAINT "order_money" CHECK ("order"."subtotal_paise" >= 0 and "order"."tax_paise" >= 0 and "order"."total_paise" = "order"."subtotal_paise" + "order"."tax_paise")
);
--> statement-breakpoint
ALTER TABLE "order" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "order_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"job_number" text NOT NULL,
	"product_id" uuid NOT NULL,
	"product_version" integer NOT NULL,
	"config" jsonb NOT NULL,
	"design_id" uuid,
	"artwork_file_id" uuid,
	"csv_file_id" uuid,
	"qty" integer NOT NULL,
	"unit_paise" integer NOT NULL,
	"subtotal_paise" bigint NOT NULL,
	"tax_paise" bigint NOT NULL,
	"total_paise" bigint NOT NULL,
	"stage" "job_stage" DEFAULT 'quote' NOT NULL,
	"flag" "job_flag" DEFAULT 'none' NOT NULL,
	"approved_proof_id" uuid,
	"delivery_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_item_jobNumber_unique" UNIQUE("job_number"),
	CONSTRAINT "order_item_position" UNIQUE("order_id","position"),
	CONSTRAINT "order_item_qty" CHECK ("order_item"."qty" >= 1),
	CONSTRAINT "order_item_money" CHECK ("order_item"."unit_paise" >= 0 and "order_item"."subtotal_paise" >= 0 and "order_item"."tax_paise" >= 0 and "order_item"."total_paise" = "order_item"."subtotal_paise" + "order_item"."tax_paise"),
	CONSTRAINT "order_item_gate" CHECK ("order_item"."stage" not in ('production', 'completed') or "order_item"."approved_proof_id" is not null)
);
--> statement-breakpoint
ALTER TABLE "order_item" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"provider" text DEFAULT 'razorpay' NOT NULL,
	"provider_order_id" text NOT NULL,
	"provider_payment_id" text,
	"status" "payment_status" DEFAULT 'created' NOT NULL,
	"amount_paise" bigint NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"signature_verified" boolean DEFAULT false NOT NULL,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_providerOrderId_unique" UNIQUE("provider_order_id"),
	CONSTRAINT "payment_providerPaymentId_unique" UNIQUE("provider_payment_id")
);
--> statement-breakpoint
ALTER TABLE "payment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payment_event" (
	"event_id" text PRIMARY KEY NOT NULL,
	"provider" text DEFAULT 'razorpay' NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_event" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "proof" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"file_id" uuid NOT NULL,
	"source" text DEFAULT 'staff' NOT NULL,
	"note" text,
	"status" "proof_status" DEFAULT 'pending' NOT NULL,
	"sent_by_id" text,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proof_version" UNIQUE("item_id","version"),
	CONSTRAINT "proof_version_positive" CHECK ("proof"."version" >= 1),
	CONSTRAINT "proof_source" CHECK ("proof"."source" in ('automatic', 'staff'))
);
--> statement-breakpoint
ALTER TABLE "proof" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "proof_decision" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proof_id" uuid NOT NULL,
	"decision" "proof_decision_kind" NOT NULL,
	"message" text,
	"actor_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proof_decision_message" CHECK ("proof_decision"."decision" = 'approved' or length(trim(coalesce("proof_decision"."message", ''))) > 0)
);
--> statement-breakpoint
ALTER TABLE "proof_decision" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_role_key_role_key_fk" FOREIGN KEY ("role_key") REFERENCES "public"."role"("key") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_role_role_key_fk" FOREIGN KEY ("role") REFERENCES "public"."role"("key") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "option_value" ADD CONSTRAINT "option_value_option_id_product_option_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."product_option"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_division_id_division_id_fk" FOREIGN KEY ("division_id") REFERENCES "public"."division"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_tax_class_id_tax_class_id_fk" FOREIGN KEY ("tax_class_id") REFERENCES "public"."tax_class"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_option" ADD CONSTRAINT "product_option_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quantity_tier" ADD CONSTRAINT "quantity_tier_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "size_preset" ADD CONSTRAINT "size_preset_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template" ADD CONSTRAINT "template_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template" ADD CONSTRAINT "template_size_preset_id_size_preset_id_fk" FOREIGN KEY ("size_preset_id") REFERENCES "public"."size_preset"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template" ADD CONSTRAINT "template_background_file_id_file_id_fk" FOREIGN KEY ("background_file_id") REFERENCES "public"."file"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "template_placeholder" ADD CONSTRAINT "template_placeholder_template_id_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."template"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "setting" ADD CONSTRAINT "setting_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settings_list_item" ADD CONSTRAINT "settings_list_item_list_id_settings_list_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."settings_list"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design" ADD CONSTRAINT "design_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design" ADD CONSTRAINT "design_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design" ADD CONSTRAINT "design_template_id_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."template"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design" ADD CONSTRAINT "design_preview_file_id_file_id_fk" FOREIGN KEY ("preview_file_id") REFERENCES "public"."file"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_file_id_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."file"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_event" ADD CONSTRAINT "job_event_item_id_order_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."order_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_event" ADD CONSTRAINT "job_event_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order" ADD CONSTRAINT "order_customer_id_user_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_design_id_design_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."design"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_artwork_file_id_file_id_fk" FOREIGN KEY ("artwork_file_id") REFERENCES "public"."file"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_csv_file_id_file_id_fk" FOREIGN KEY ("csv_file_id") REFERENCES "public"."file"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_approved_proof_id_proof_id_fk" FOREIGN KEY ("approved_proof_id") REFERENCES "public"."proof"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_order_id_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."order"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof" ADD CONSTRAINT "proof_item_id_order_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."order_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof" ADD CONSTRAINT "proof_file_id_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof" ADD CONSTRAINT "proof_sent_by_id_user_id_fk" FOREIGN KEY ("sent_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof_decision" ADD CONSTRAINT "proof_decision_proof_id_proof_id_fk" FOREIGN KEY ("proof_id") REFERENCES "public"."proof"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proof_decision" ADD CONSTRAINT "proof_decision_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_user_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_single_owner" ON "user" USING btree ("is_owner") WHERE "user"."is_owner";--> statement-breakpoint
CREATE INDEX "user_role_idx" ON "user" USING btree ("role");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "product_division_idx" ON "product" USING btree ("division_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tax_class_single_default" ON "tax_class" USING btree ("is_default") WHERE "tax_class"."is_default";--> statement-breakpoint
CREATE INDEX "template_product_idx" ON "template" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "file_owner_idx" ON "file" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "design_user_idx" ON "design" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "job_event_item_idx" ON "job_event" USING btree ("item_id","created_at");--> statement-breakpoint
CREATE INDEX "order_customer_idx" ON "order" USING btree ("customer_id","created_at");--> statement-breakpoint
CREATE INDEX "order_status_idx" ON "order" USING btree ("status");--> statement-breakpoint
CREATE INDEX "order_item_stage_idx" ON "order_item" USING btree ("stage","flag");--> statement-breakpoint
CREATE INDEX "order_item_product_idx" ON "order_item" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "payment_order_idx" ON "payment" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "proof_decision_proof_idx" ON "proof_decision" USING btree ("proof_id");