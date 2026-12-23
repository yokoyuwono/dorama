CREATE TABLE `provider_balances` (
	`provider` text PRIMARY KEY NOT NULL,
	`balance` real NOT NULL,
	`low_threshold` real,
	`set_at` integer NOT NULL,
	`set_by` text,
	`alert_level` text,
	`alerted_at` integer
);
--> statement-breakpoint
CREATE TABLE `provider_usage` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`amount` real NOT NULL,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`ref` text,
	`mock` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `provider_usage_idx` ON `provider_usage` (`provider`,`created_at`);