-- Static roles (D16 revised): drop the dynamic role tables, keep user.role as plain text.
-- Hand-ordered: the foreign key goes first, because DROP TABLE ... CASCADE would remove it
-- and the generated DROP CONSTRAINT would then fail.
ALTER TABLE "user" DROP CONSTRAINT "user_role_role_key_fk";--> statement-breakpoint
DROP TABLE "role_permission" CASCADE;--> statement-breakpoint
DROP TABLE "role" CASCADE;--> statement-breakpoint
-- old role keys (customer, production, designer) become member before the check is added
UPDATE "user" SET "role" = 'member' WHERE "role" NOT IN ('admin', 'member');--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "role" SET DEFAULT 'member';--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_role_known" CHECK ("user"."role" in ('admin', 'member'));--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_owner_is_admin" CHECK (not "user"."is_owner" or "user"."role" = 'admin');
