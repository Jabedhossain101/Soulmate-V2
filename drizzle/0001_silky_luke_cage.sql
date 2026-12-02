ALTER TABLE "users" ADD COLUMN "last_login_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "status_reason" varchar(300);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "deleted_reason" varchar(300);