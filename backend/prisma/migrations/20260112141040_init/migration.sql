-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "email" VARCHAR(255),
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "extension_api_key" VARCHAR(255),
    "last_fan_sync" TIMESTAMP(3),
    "last_message_sync" TIMESTAMP(3),
    "last_earnings_sync" TIMESTAMP(3),
    "last_analytics_sync" TIMESTAMP(3),
    "extension_installed" BOOLEAN NOT NULL DEFAULT false,
    "extension_version" VARCHAR(20),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fans" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "of_id" VARCHAR(100) NOT NULL,
    "username" VARCHAR(255) NOT NULL,
    "display_name" VARCHAR(255),
    "avatar_url" TEXT,
    "subscribed_at" TIMESTAMP(3),
    "subscription_price" DECIMAL(10,2),
    "is_active" BOOLEAN DEFAULT true,
    "total_spent" DECIMAL(10,2) DEFAULT 0,
    "messages_count" INTEGER DEFAULT 0,
    "last_message_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "fan_id" INTEGER,
    "of_message_id" VARCHAR(100) NOT NULL,
    "fan_of_id" VARCHAR(100) NOT NULL,
    "content" TEXT,
    "media_urls" TEXT[],
    "price" DECIMAL(10,2) DEFAULT 0,
    "sent_at" TIMESTAMP(3),
    "is_from_creator" BOOLEAN DEFAULT false,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "earnings" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "period" VARCHAR(20) NOT NULL,
    "total" DECIMAL(10,2) DEFAULT 0,
    "subscriptions" DECIMAL(10,2) DEFAULT 0,
    "messages" DECIMAL(10,2) DEFAULT 0,
    "tips" DECIMAL(10,2) DEFAULT 0,
    "posts" DECIMAL(10,2) DEFAULT 0,
    "referrals" DECIMAL(10,2) DEFAULT 0,
    "streams" DECIMAL(10,2) DEFAULT 0,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "earnings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "total_fans" INTEGER DEFAULT 0,
    "active_fans" INTEGER DEFAULT 0,
    "new_fans_today" INTEGER DEFAULT 0,
    "new_fans_week" INTEGER DEFAULT 0,
    "new_fans_month" INTEGER DEFAULT 0,
    "profile_views" INTEGER DEFAULT 0,
    "likes_received" INTEGER DEFAULT 0,
    "messages_received" INTEGER DEFAULT 0,
    "messages_sent" INTEGER DEFAULT 0,
    "posts_count" INTEGER DEFAULT 0,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analytics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_extension_api_key_key" ON "users"("extension_api_key");

-- CreateIndex
CREATE INDEX "fans_user_id_idx" ON "fans"("user_id");

-- CreateIndex
CREATE INDEX "fans_of_id_idx" ON "fans"("of_id");

-- CreateIndex
CREATE INDEX "fans_is_active_idx" ON "fans"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "fans_user_id_of_id_key" ON "fans"("user_id", "of_id");

-- CreateIndex
CREATE INDEX "messages_user_id_idx" ON "messages"("user_id");

-- CreateIndex
CREATE INDEX "messages_fan_id_idx" ON "messages"("fan_id");

-- CreateIndex
CREATE UNIQUE INDEX "messages_user_id_of_message_id_key" ON "messages"("user_id", "of_message_id");

-- CreateIndex
CREATE INDEX "earnings_user_id_idx" ON "earnings"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "earnings_user_id_period_key" ON "earnings"("user_id", "period");

-- CreateIndex
CREATE INDEX "analytics_user_id_idx" ON "analytics"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "analytics_user_id_date_key" ON "analytics"("user_id", "date");

-- AddForeignKey
ALTER TABLE "fans" ADD CONSTRAINT "fans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_fan_id_fkey" FOREIGN KEY ("fan_id") REFERENCES "fans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "earnings" ADD CONSTRAINT "earnings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics" ADD CONSTRAINT "analytics_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
