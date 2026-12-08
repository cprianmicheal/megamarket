import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword, verifyPassword } from './security.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'megastore.db');

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (_db) return _db;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  try {
    const db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA foreign_keys = ON;');
    initSchema(db);
    applyMigrationsAndExtendedTables(db);
    seedInitialData(db);
    seedExtendedData(db);
    ensurePoliciesAndAdminPassword(db);
    _db = db;
    return db;
  } catch (err) {
    console.error('Database open/migration error, attempting recovery:', err);
    try {
      if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);
      if (fs.existsSync(DB_PATH + '-wal')) fs.unlinkSync(DB_PATH + '-wal');
      if (fs.existsSync(DB_PATH + '-shm')) fs.unlinkSync(DB_PATH + '-shm');
    } catch {}

    const db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA foreign_keys = ON;');
    initSchema(db);
    applyMigrationsAndExtendedTables(db);
    seedInitialData(db);
    seedExtendedData(db);
    ensurePoliciesAndAdminPassword(db);
    _db = db;
    return db;
  }
}

function safeAddColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function applyMigrationsAndExtendedTables(db: DatabaseSync): void {
  // Safe incremental columns on existing tables
  safeAddColumn(db, 'users', 'email_opt_out', 'INTEGER NOT NULL DEFAULT 0');
  safeAddColumn(db, 'users', 'unsubscribe_token', 'TEXT');
  safeAddColumn(db, 'users', 'affiliate_tier', "TEXT NOT NULL DEFAULT 'free'");
  safeAddColumn(db, 'users', 'affiliate_paid_at', 'TEXT');
  safeAddColumn(db, 'users', 'admin_role', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'users', 'admin_permissions_json', "TEXT NOT NULL DEFAULT '[]'");
  try {
    db.prepare(
      "UPDATE users SET admin_role = 'super_admin', admin_permissions_json = '[\"*\"]' WHERE id = 'owner' AND (admin_role = '' OR admin_role IS NULL)"
    ).run();
  } catch {
    // ignore on initial boot before owner insert
  }

  safeAddColumn(db, 'email_tokens', 'attempts', 'INTEGER NOT NULL DEFAULT 0');
  safeAddColumn(db, 'email_tokens', 'last_sent_at', 'INTEGER NOT NULL DEFAULT 0');

  safeAddColumn(db, 'products', 'variations_json', "TEXT NOT NULL DEFAULT '[]'");
  safeAddColumn(db, 'products', 'weight_kg', 'REAL NOT NULL DEFAULT 1.0');
  safeAddColumn(db, 'products', 'is_featured_store', 'INTEGER NOT NULL DEFAULT 0');
  safeAddColumn(db, 'products', 'sku', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'products', 'subcategory', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'products', 'images_json', "TEXT NOT NULL DEFAULT '[]'");
  safeAddColumn(db, 'products', 'video_url', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'products', 'specs_json', "TEXT NOT NULL DEFAULT '[]'");
  safeAddColumn(db, 'products', 'colors_json', "TEXT NOT NULL DEFAULT '[]'");
  safeAddColumn(db, 'products', 'sizes_json', "TEXT NOT NULL DEFAULT '[]'");
  safeAddColumn(db, 'products', 'tags_json', "TEXT NOT NULL DEFAULT '[]'");
  safeAddColumn(db, 'products', 'shipping_info', "TEXT NOT NULL DEFAULT 'Same-day dispatch across Kogi State · 1-3 days nationwide'");
  safeAddColumn(db, 'products', 'related_ids_json', "TEXT NOT NULL DEFAULT '[]'");
  safeAddColumn(db, 'products', 'availability', "TEXT NOT NULL DEFAULT 'in_stock'");

  safeAddColumn(db, 'orders', 'platform_service_fee', 'REAL NOT NULL DEFAULT 0');
  safeAddColumn(db, 'orders', 'payment_processor_fee', 'REAL NOT NULL DEFAULT 0');
  safeAddColumn(db, 'orders', 'tracking_code', 'TEXT');
  safeAddColumn(db, 'orders', 'currency', "TEXT NOT NULL DEFAULT 'NGN'");
  safeAddColumn(db, 'orders', 'invoice_number', 'TEXT');
  safeAddColumn(db, 'orders', 'bank_transfer_ref', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'orders', 'bank_transfer_sender', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'orders', 'bank_transfer_proof', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'orders', 'bank_verified_at', 'TEXT');
  safeAddColumn(db, 'orders', 'bank_verified_by', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'orders', 'payment_verified', 'INTEGER NOT NULL DEFAULT 0');

  safeAddColumn(db, 'withdrawals', 'payout_type', "TEXT NOT NULL DEFAULT 'seller'");
  safeAddColumn(db, 'withdrawals', 'bank_code', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'withdrawals', 'account_number', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'withdrawals', 'account_name', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'withdrawals', 'paystack_recipient_code', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'withdrawals', 'paystack_transfer_ref', "TEXT NOT NULL DEFAULT ''");
  safeAddColumn(db, 'withdrawals', 'payout_method', "TEXT NOT NULL DEFAULT 'manual'");
  safeAddColumn(db, 'withdrawals', 'admin_note', "TEXT NOT NULL DEFAULT ''");

  // Normalize currency defaults in existing database rows to NGN cleanly
  try {
    db.exec(`
      UPDATE orders SET currency = 'NGN' WHERE currency = 'USD' OR currency IS NULL;
      UPDATE platform_charges SET currency = 'NGN' WHERE currency = 'USD';
      UPDATE affiliate_plans SET currency = 'NGN' WHERE currency = 'USD';
      UPDATE order_messages SET summary = REPLACE(summary, '$', '₦') WHERE summary LIKE '%$%';
      UPDATE admin_messages SET preview = REPLACE(preview, '$', '₦') WHERE preview LIKE '%$%';
      UPDATE vip_packages SET benefits_json = REPLACE(benefits_json, '$', '₦') WHERE benefits_json LIKE '%$%';
    `);
  } catch {
    // tables may not exist yet on fresh DB
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS platform_charges (
      key TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      category TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      mode TEXT NOT NULL DEFAULT 'percent',
      amount REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'NGN',
      min_amount REAL NOT NULL DEFAULT 0,
      max_amount REAL NOT NULL DEFAULT 0,
      applies_when TEXT NOT NULL DEFAULT 'always',
      description TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS delivery_zones (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'Kogi State',
      base_fee REAL NOT NULL DEFAULT 3,
      per_kg_fee REAL NOT NULL DEFAULT 0.5,
      eta TEXT NOT NULL DEFAULT 'Same Day',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS affiliate_plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tier TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'NGN',
      commission_bonus_pct REAL NOT NULL DEFAULT 0,
      benefits_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS affiliate_invites (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      invited_name TEXT NOT NULL DEFAULT '',
      product_ids_json TEXT NOT NULL DEFAULT '[]',
      commission_pct_override REAL,
      token TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS affiliate_links (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      tracking_code TEXT NOT NULL UNIQUE,
      commission_pct REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      clicks_count INTEGER NOT NULL DEFAULT 0,
      conversions_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS referral_clicks (
      id TEXT PRIMARY KEY,
      affiliate_user_id TEXT NOT NULL,
      affiliate_code TEXT NOT NULL,
      product_id TEXT,
      link_id TEXT,
      visitor_ip_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS affiliate_commissions (
      id TEXT PRIMARY KEY,
      affiliate_user_id TEXT NOT NULL,
      order_id TEXT NOT NULL,
      suborder_id TEXT,
      product_id TEXT NOT NULL,
      order_total REAL NOT NULL,
      commission_pct REAL NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      unlock_at TEXT,
      approved_at TEXT,
      paid_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (affiliate_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS seller_suborders (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      seller_id TEXT NOT NULL,
      seller_name TEXT NOT NULL,
      items_json TEXT NOT NULL,
      subtotal REAL NOT NULL,
      delivery_fee REAL NOT NULL DEFAULT 0,
      platform_commission REAL NOT NULL DEFAULT 0,
      seller_net REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'New Orders',
      tracking_code TEXT UNIQUE,
      rejection_reason TEXT NOT NULL DEFAULT '',
      courier_id TEXT,
      courier_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS shipments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      suborder_id TEXT,
      tracking_code TEXT NOT NULL UNIQUE,
      seller_id TEXT NOT NULL,
      customer_user_id TEXT,
      customer_email TEXT NOT NULL,
      kogi_zone TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Accepted Orders',
      courier_id TEXT,
      courier_name TEXT NOT NULL DEFAULT 'Mega Store Express',
      courier_phone TEXT NOT NULL DEFAULT '+234 805 771 2201',
      gps_active INTEGER NOT NULL DEFAULT 0,
      estimated_delivery_at TEXT,
      delivered_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tracking_events (
      id TEXT PRIMARY KEY,
      shipment_id TEXT NOT NULL,
      tracking_code TEXT NOT NULL,
      step_key TEXT NOT NULL,
      step_label TEXT NOT NULL,
      location_text TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      actor_role TEXT NOT NULL DEFAULT 'system',
      actor_name TEXT NOT NULL DEFAULT 'Mega Store',
      created_at TEXT NOT NULL,
      FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS gps_locations (
      id TEXT PRIMARY KEY,
      shipment_id TEXT NOT NULL,
      tracking_code TEXT NOT NULL,
      courier_id TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      accuracy_m REAL,
      heading REAL,
      speed_mps REAL,
      recorded_at TEXT NOT NULL,
      FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      role_scope TEXT NOT NULL DEFAULT 'customer',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      link_tab TEXT NOT NULL DEFAULT '',
      related_id TEXT NOT NULL DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS flash_announcements (
      id TEXT PRIMARY KEY,
      headline TEXT NOT NULL,
      content TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      cta_label TEXT NOT NULL DEFAULT '',
      cta_url TEXT NOT NULL DEFAULT '',
      audience TEXT NOT NULL DEFAULT 'all',
      placement TEXT NOT NULL DEFAULT 'top_banner',
      publish_at TEXT NOT NULL,
      expiry_at TEXT,
      max_impressions_per_user INTEGER NOT NULL DEFAULT 3,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ad_banners (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      cta_label TEXT NOT NULL DEFAULT 'Shop Now',
      target_url TEXT NOT NULL DEFAULT '',
      placement TEXT NOT NULL DEFAULT 'homepage_banner',
      seller_id TEXT,
      package_type TEXT NOT NULL DEFAULT 'banner_slot',
      fee_paid REAL NOT NULL DEFAULT 0,
      impressions INTEGER NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ad_events (
      id TEXT PRIMARY KEY,
      ad_type TEXT NOT NULL,
      ad_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      user_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS marketing_integrations (
      id TEXT PRIMARY KEY,
      adsense_pub_id TEXT NOT NULL DEFAULT '',
      adsense_slot_id TEXT NOT NULL DEFAULT '',
      adsense_approved INTEGER NOT NULL DEFAULT 0,
      meta_pixel_id TEXT NOT NULL DEFAULT '',
      ga4_id TEXT NOT NULL DEFAULT '',
      gtm_id TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_campaigns (
      id TEXT PRIMARY KEY,
      subject TEXT NOT NULL,
      heading TEXT NOT NULL,
      body_text TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      cta_label TEXT NOT NULL DEFAULT '',
      cta_url TEXT NOT NULL DEFAULT '',
      audience TEXT NOT NULL DEFAULT 'all',
      scheduled_at TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      sent_count INTEGER NOT NULL DEFAULT 0,
      failed_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_queue (
      id TEXT PRIMARY KEY,
      recipient_email TEXT NOT NULL,
      user_id TEXT,
      subject TEXT NOT NULL,
      template TEXT NOT NULL,
      html_body TEXT NOT NULL,
      campaign_id TEXT,
      is_promotional INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'queued',
      retry_count INTEGER NOT NULL DEFAULT 0,
      max_retries INTEGER NOT NULL DEFAULT 3,
      next_retry_at INTEGER NOT NULL,
      last_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      sent_at TEXT
    );

    CREATE TABLE IF NOT EXISTS webhook_events (
      event_id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      event_type TEXT NOT NULL,
      reference TEXT NOT NULL,
      processed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      parent_id TEXT,
      image_url TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promotions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL,
      code TEXT NOT NULL DEFAULT '',
      discount_pct REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      min_order_amount REAL NOT NULL DEFAULT 0,
      target_category TEXT NOT NULL DEFAULT '',
      target_product_ids_json TEXT NOT NULL DEFAULT '[]',
      banner_image_url TEXT NOT NULL DEFAULT '',
      start_at TEXT NOT NULL,
      end_at TEXT NOT NULL,
      usage_limit INTEGER NOT NULL DEFAULT 0,
      usage_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS homepage_sections (
      section_key TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      badge_text TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      user_name TEXT NOT NULL,
      user_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      order_id TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      admin_reply TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'footer',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cookie_preferences (
      visitor_id TEXT PRIMARY KEY,
      essential INTEGER NOT NULL DEFAULT 1,
      analytics INTEGER NOT NULL DEFAULT 1,
      marketing INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_suborders_order ON seller_suborders(order_id);
    CREATE INDEX IF NOT EXISTS idx_suborders_seller ON seller_suborders(seller_id);
    CREATE INDEX IF NOT EXISTS idx_shipments_code ON shipments(tracking_code);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_aff_comm_user ON affiliate_commissions(affiliate_user_id, status);
    CREATE INDEX IF NOT EXISTS idx_email_queue_status ON email_queue(status, next_retry_at);
    CREATE INDEX IF NOT EXISTS idx_categories_sort ON categories(sort_order, is_active);
    CREATE INDEX IF NOT EXISTS idx_promotions_active ON promotions(is_active, start_at, end_at);
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
    CREATE INDEX IF NOT EXISTS idx_support_user ON support_tickets(user_id, status);
  `);
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'buyer',
      email_verified INTEGER NOT NULL DEFAULT 0,
      avatar_url TEXT NOT NULL DEFAULT '',
      delivery_addresses_json TEXT NOT NULL DEFAULT '[]',
      business_name TEXT NOT NULL DEFAULT '',
      seller_status TEXT NOT NULL DEFAULT 'none',
      seller_verified INTEGER NOT NULL DEFAULT 0,
      seller_bio TEXT NOT NULL DEFAULT '',
      seller_plan TEXT NOT NULL DEFAULT 'free',
      kyc_doc_name TEXT NOT NULL DEFAULT '',
      kyc_doc_data TEXT NOT NULL DEFAULT '',
      affiliate_code TEXT UNIQUE,
      affiliate_fee_paid INTEGER NOT NULL DEFAULT 0,
      affiliate_earnings REAL NOT NULL DEFAULT 0,
      seller_earnings REAL NOT NULL DEFAULT 0,
      rewards_points INTEGER NOT NULL DEFAULT 0,
      vip_tier TEXT NOT NULL DEFAULT 'Bronze',
      vip_subscription_plan TEXT NOT NULL DEFAULT 'none',
      vip_expires_at TEXT,
      birthday_claimed INTEGER NOT NULL DEFAULT 0,
      ai_privacy_consent INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS email_tokens (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      target_email TEXT NOT NULL,
      code TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      brand TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      original_price REAL,
      rating REAL NOT NULL DEFAULT 4.8,
      review_count INTEGER NOT NULL DEFAULT 0,
      description TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      featured_section TEXT NOT NULL DEFAULT 'catalog',
      is_flash_sale INTEGER NOT NULL DEFAULT 0,
      flash_ends_at TEXT,
      flash_discount_pct INTEGER NOT NULL DEFAULT 0,
      seller_id TEXT NOT NULL,
      seller_name TEXT NOT NULL,
      affiliate_commission_pct REAL NOT NULL DEFAULT 8,
      platform_share_pct REAL NOT NULL DEFAULT 10,
      artwork_type TEXT NOT NULL DEFAULT 'image',
      image_url TEXT NOT NULL,
      is_sponsored INTEGER NOT NULL DEFAULT 0,
      sales_count INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS price_history (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      price REAL NOT NULL,
      recorded_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      saved_for_later INTEGER NOT NULL DEFAULT 0,
      UNIQUE(user_id, product_id, saved_for_later),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS wishlists (
      user_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, product_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      kogi_zone TEXT NOT NULL,
      shipping_address TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pending',
      payment_reference TEXT,
      subtotal REAL NOT NULL,
      delivery_fee REAL NOT NULL,
      tax_amount REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL,
      platform_share_total REAL NOT NULL DEFAULT 0,
      affiliate_commission_total REAL NOT NULL DEFAULT 0,
      affiliate_code TEXT,
      promo_code TEXT,
      status TEXT NOT NULL DEFAULT 'Pending Confirmation',
      delivery_otp TEXT NOT NULL DEFAULT '',
      delivery_agent_id TEXT,
      delivery_partner TEXT NOT NULL DEFAULT 'Mega Store Express',
      proof_of_delivery TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      seller_id TEXT NOT NULL,
      seller_name TEXT NOT NULL,
      platform_share REAL NOT NULL,
      affiliate_commission REAL NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_messages (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      recipient_name TEXT NOT NULL,
      buyer_name TEXT NOT NULL,
      buyer_phone TEXT NOT NULL,
      kogi_zone TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      summary TEXT NOT NULL,
      product_amount REAL NOT NULL,
      delivery_fee REAL NOT NULL,
      total_due_on_delivery REAL NOT NULL,
      platform_share REAL NOT NULL,
      affiliate_code TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      media_url TEXT NOT NULL DEFAULT '',
      verified_purchase INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS product_questions (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      question TEXT NOT NULL,
      answer TEXT NOT NULL DEFAULT '',
      answered_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS seller_messages (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seller_followers (
      seller_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (seller_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS group_buys (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      creator_id TEXT NOT NULL,
      creator_name TEXT NOT NULL,
      target_participants INTEGER NOT NULL,
      group_price REAL NOT NULL,
      expires_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS group_buy_participants (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      joined_at TEXT NOT NULL,
      UNIQUE(group_id, user_id),
      FOREIGN KEY (group_id) REFERENCES group_buys(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS auctions (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      seller_id TEXT NOT NULL,
      title TEXT NOT NULL,
      start_price REAL NOT NULL,
      min_increment REAL NOT NULL,
      current_bid REAL NOT NULL,
      highest_bidder_id TEXT,
      highest_bidder_name TEXT,
      ends_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'live',
      created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS auction_bids (
      id TEXT PRIMARY KEY,
      auction_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      amount REAL NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (auction_id) REFERENCES auctions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS price_alerts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      target_price REAL NOT NULL,
      notify_restock INTEGER NOT NULL DEFAULT 1,
      triggered INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS live_sessions (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL,
      seller_name TEXT NOT NULL,
      title TEXT NOT NULL,
      featured_product_id TEXT NOT NULL,
      promo_code TEXT NOT NULL DEFAULT '',
      stream_url TEXT NOT NULL DEFAULT '',
      viewer_count INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'live',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS live_comments (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES live_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ad_campaigns (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL,
      seller_name TEXT NOT NULL,
      product_id TEXT NOT NULL,
      placement TEXT NOT NULL,
      budget REAL NOT NULL,
      duration_days INTEGER NOT NULL,
      impressions INTEGER NOT NULL DEFAULT 0,
      clicks INTEGER NOT NULL DEFAULT 0,
      conversions INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS withdrawals (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL,
      seller_name TEXT NOT NULL,
      amount REAL NOT NULL,
      bank_details TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      order_id TEXT,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      reference TEXT NOT NULL,
      gateway TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS disputes (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      resolution_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      id TEXT PRIMARY KEY,
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL,
      template TEXT NOT NULL,
      status TEXT NOT NULL,
      error_message TEXT NOT NULL DEFAULT '',
      html_body TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vip_packages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      duration_days INTEGER NOT NULL,
      benefits_json TEXT NOT NULL,
      free_delivery_threshold REAL NOT NULL DEFAULT 100
    );

    CREATE TABLE IF NOT EXISTS reward_challenges (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      points_reward INTEGER NOT NULL,
      target_orders INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      tag TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      due TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_messages (
      id TEXT PRIMARY KEY,
      sender TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      preview TEXT NOT NULL,
      time TEXT NOT NULL,
      unread INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS policies (
      id TEXT PRIMARY KEY,
      version TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subheading TEXT NOT NULL,
      sections_json TEXT NOT NULL,
      full_terms TEXT NOT NULL,
      full_privacy TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL DEFAULT 'owner',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS policy_acceptances (
      id TEXT PRIMARY KEY,
      policy_id TEXT NOT NULL,
      policy_version TEXT NOT NULL,
      user_id TEXT,
      visitor_token TEXT,
      accepted_at TEXT NOT NULL,
      ip_hint TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (policy_id) REFERENCES policies(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_issues (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      suborder_id TEXT,
      user_id TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      issue_type TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      admin_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS guest_tracking_otps (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      tracking_code TEXT NOT NULL DEFAULT '',
      target_email TEXT NOT NULL,
      code TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);
}

function ensurePoliciesAndAdminPassword(db: DatabaseSync): void {
  // Ensure owner password matches updated admin password request ('Cyprian') if still on initial seed
  const ownerRow = db
    .prepare("SELECT password_hash FROM users WHERE id = 'owner'")
    .get() as { password_hash: string } | undefined;
  if (ownerRow && verifyPassword('cyprian2026', ownerRow.password_hash)) {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = 'owner'").run(hashPassword('Cyprian'));
  }

  // Clean up any legacy AI wording or version labels in existing policies
  try {
    db.prepare(`
      UPDATE policies
      SET full_terms = REPLACE(full_terms, ' (v1.0.0)', ''),
          full_privacy = REPLACE(REPLACE(full_privacy, ' (v1.0.0)', ''), 'optional Mega AI shopping assistance (strictly controlled via your AI Privacy Consent toggle)', 'personalized shopping preferences'),
          sections_json = REPLACE(sections_json, 'optional AI recommendations (with explicit opt-in consent)', 'personalized shopping recommendations')
      WHERE full_terms LIKE '%v1.0.0%' OR full_privacy LIKE '%Mega AI%' OR sections_json LIKE '%AI recommendations%'
    `).run();
  } catch {}

  const existingPolicyCount = (db.prepare('SELECT COUNT(*) as c FROM policies').get() as { c: number }).c;
  if (existingPolicyCount > 0) return;

  const sections = [
    {
      number: 1,
      title: 'Terms and Conditions',
      summary: 'Rules governing access to Mega Store, marketplace transactions, and platform use.',
      body: 'By accessing or using Mega Store, you agree to comply with applicable Nigerian commercial regulations and Mega Store marketplace rules. Accounts are personal and non-transferable. Mega Store reserves the right to suspend accounts engaging in fraud, abusive conduct, counterfeit listings, or chargeback manipulation.',
    },
    {
      number: 2,
      title: 'Privacy Policy',
      summary: 'How Mega Store collects, encrypts, uses, and protects your personal & delivery data.',
      body: 'Mega Store collects only data essential to process orders, deliver across Kogi State, verify accounts, and provide personalized shopping recommendations. Passwords are salted and hashed with scrypt, profile images are isolated per user ID, and personal contact details are never sold to third parties.',
    },
    {
      number: 3,
      title: 'Customer Responsibilities',
      summary: 'Accurate shipping details, lawful use, and honest product reviews.',
      body: 'Customers must provide accurate phone numbers and Kogi State delivery addresses, inspect Pay-on-Delivery parcels promptly upon courier arrival, keep login passwords confidential, and submit truthful reviews and Q&A questions.',
    },
    {
      number: 4,
      title: 'Product Information and Pricing',
      summary: 'Transparency on seller listings, stock availability, flash deals, and discounts.',
      body: 'All prices in Naira (₦), flash discounts, group-buy targets, and auction increments are displayed clearly prior to checkout. While sellers strive for accuracy in specifications and studio photos, occasional typographical or stock sync adjustments may occur before dispatch confirmation.',
    },
    {
      number: 5,
      title: 'Orders and Payments',
      summary: 'Kogi State Delivery-Before-Pay, Bank Transfer verification, and Paystack digital settlements.',
      body: 'Mega Store supports Pay-on-Delivery across Lokoja and all Kogi LGA zones, Bank Transfer with administrator payment verification, and verified Paystack card/bank payments. Every order generates an owner notification and a 6-digit delivery verification OTP.',
    },
    {
      number: 6,
      title: 'Delivery and Shipping',
      summary: 'Estimated transit times, Kogi LGA zone fees, and rider OTP handoff.',
      body: 'Orders are dispatched through Mega Store Express and Kogi Rapid Dispatch partners. Customers inspect their package before paying the rider for Pay-on-Delivery orders and provide the 6-digit OTP upon successful delivery.',
    },
    {
      number: 7,
      title: 'Returns, Refunds and Cancellations',
      summary: '7-day return eligibility for damaged, defective, or mismatched items.',
      body: 'Unopened or defective items may be returned within 7 days of delivery. Orders can be cancelled before rider dispatch. Verified Paystack refunds are processed back to the original payment method through the Owner Resolution Desk.',
    },
    {
      number: 8,
      title: 'Account Security',
      summary: 'Strong 8+ character passwords, email verification, and 15-day session protection.',
      body: 'Accounts require strong passwords combining uppercase, lowercase, digits, and special characters. Mega Store uses HTTP-only encrypted session tokens with a 15-day persistent validity window and automated email verification for sensitive account updates.',
    },
    {
      number: 9,
      title: 'Seller and Marketplace Responsibilities',
      summary: 'KYC verification badges, authentic inventory, and platform/affiliate commission splits.',
      body: 'Independent sellers must submit valid business/KYC verification documents, fulfill Kogi State and nationwide orders promptly, maintain honest inventory counts, and abide by Mega Store’s transparent platform and affiliate commission schedule.',
    },
    {
      number: 10,
      title: 'Customer Support and Dispute Resolution',
      summary: 'Direct buyer-seller messaging, support tickets, dispute filing, and owner mediation.',
      body: 'If any order discrepancy occurs, customers may message the seller or open a support ticket or formal order dispute directly from Account Settings. Mega Store Owner Support reviews evidence, delivery OTP logs, and payment receipts to resolve claims fairly.',
    },
  ];

  const fullTerms = `MEGA STORE COMPLETE TERMS AND CONDITIONS

1. Acceptance of Terms: Accessing Mega Store constitutes acceptance of these Terms and Conditions.
2. Multi-Vendor Marketplace: Mega Store hosts official products and verified independent sellers. Sellers remain responsible for product authenticity, warranties, and timely dispatch.
3. Kogi Delivery-Before-Pay, Bank Transfer & Online Checkout: Pay-on-Delivery orders require accurate phone reachability and recipient inspection upon courier arrival. Bank transfer orders await administrator verification before dispatch. Paystack orders are confirmed via server-side gateway verification.
4. Affiliate & Commission Rules: Registered affiliates earn commissions on referred purchases once activated. Self-referral abuse or fraudulent traffic is prohibited.
5. Intellectual Property & Acceptable Use: Users may not scrape catalogs, upload malicious files, or misrepresent verified vendor identities.`;

  const fullPrivacy = `MEGA STORE COMPLETE PRIVACY POLICY

1. Data We Collect: Name, email, phone number, Kogi State delivery addresses, order history, and optional customer profile photos stored securely in isolated per-user directories.
2. How We Use Data: Order fulfillment, courier dispatch OTP confirmation, email verification, fraud prevention, and personalized shopping preferences.
3. Storage & Security: Passwords are encrypted with random salts using scrypt. Uploaded profile pictures undergo binary magic-byte inspection and strict user-level ownership isolation.
4. Your Rights: You may update your profile, replace or delete your profile photo, change your email or password, and manage cookie preferences anytime inside Account Settings.`;

  const now = '2026-12-07T00:00:00Z';
  db.prepare(
    `INSERT INTO policies (id, version, title, subheading, sections_json, full_terms, full_privacy, is_active, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'owner', ?, ?)`
  ).run(
    'pol-v1',
    '1.0.0',
    'Welcome to Mega Store',
    'Please read and accept our policies before continuing.',
    JSON.stringify(sections),
    fullTerms,
    fullPrivacy,
    now,
    now
  );
}

function seedInitialData(db: DatabaseSync): void {
  const existingUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (existingUsers > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (
      id, full_name, email, phone, password_hash, role, email_verified,
      business_name, seller_status, seller_verified, seller_bio, seller_plan,
      affiliate_code, affiliate_fee_paid, affiliate_earnings, seller_earnings,
      rewards_points, vip_tier, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertUser.run(
    'owner',
    'Cyprian (Store Owner)',
    'owner@megastore.com',
    '+234 800 555 0199',
    hashPassword('Cyprian'),
    'both',
    1,
    'Mega Store Official',
    'approved',
    1,
    'Official flagship storefront for curated electronics, fragrances & fast Kogi dispatch.',
    'enterprise',
    'MEGAOWNER',
    1,
    148.5,
    4280.0,
    5200,
    'Platinum',
    '2026-11-01T08:00:00Z'
  );

  insertUser.run(
    'seller-kemi',
    'Kemi Adeyemi',
    'kemi@digitalhub.ng',
    '+234 803 442 8810',
    hashPassword('MegaStore@2026'),
    'both',
    1,
    'Kemi Digital & Gadgets',
    'approved',
    1,
    'Verified Kogi & Abuja tech vendor specializing in wearables, audio, and lifestyle accessories.',
    'pro',
    'KEMI10',
    1,
    64.0,
    792.0,
    2450,
    'Gold',
    '2026-11-12T10:00:00Z'
  );

  insertUser.run(
    'agent-musa',
    'Musa Ibrahim (Kogi Dispatch Rider)',
    'dispatch@megastore.com',
    '+234 805 771 2201',
    hashPassword('Rider@2026'),
    'delivery_agent',
    1,
    'Lokoja Express Logistics',
    'none',
    1,
    'Same-day Kogi State delivery rider across Lokoja, Okene, Anyigba & Ajaokuta.',
    'free',
    'RIDERMUSA',
    0,
    0,
    0,
    400,
    'Silver',
    '2026-11-15T09:00:00Z'
  );

  const productsSeed: Array<{
    id: string;
    name: string;
    brand: string;
    category: string;
    price: number;
    originalPrice: number | null;
    rating: number;
    reviewCount: number;
    description: string;
    stock: number;
    featuredSection: string;
    isFlashSale: number;
    sellerId: string;
    sellerName: string;
    affiliateCommissionPct: number;
    imageUrl: string;
    isSponsored: number;
    salesCount: number;
    createdAt: string;
  }> = [
    {
      id: 'prod-velvet-noir',
      name: 'Velvet Noir Eau De Parfum',
      brand: 'Maison Lumiere',
      category: 'Fragrance',
      price: 84,
      originalPrice: 120,
      rating: 4.9,
      reviewCount: 318,
      description: 'Warm amber, spiced bergamot, and smoked cedarwood bottled in faceted architectural glass.',
      stock: 42,
      featuredSection: 'love',
      isFlashSale: 1,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 8,
      imageUrl: '/src/assets/images/prod_perfume_velvet_1796679023639.jpg',
      isSponsored: 1,
      salesCount: 94,
      createdAt: '2026-11-18T09:00:00Z',
    },
    {
      id: 'prod-apex-watch',
      name: 'Apex Pro Smartwatch',
      brand: 'Apex',
      category: 'Wearables',
      price: 199,
      originalPrice: 249,
      rating: 4.8,
      reviewCount: 412,
      description: 'Matte titanium chassis with always-on sapphire AMOLED display, dual-band GPS, and 10-day battery.',
      stock: 27,
      featuredSection: 'both',
      isFlashSale: 1,
      sellerId: 'seller-kemi',
      sellerName: 'Kemi Digital & Gadgets',
      affiliateCommissionPct: 7,
      imageUrl: '/src/assets/images/prod_smartwatch_apex_1796679023339.jpg',
      isSponsored: 1,
      salesCount: 118,
      createdAt: '2026-11-20T10:30:00Z',
    },
    {
      id: 'prod-brewmaster',
      name: 'BrewMaster Coffee Maker',
      brand: 'BrewMaster',
      category: 'Appliances',
      price: 79,
      originalPrice: 99,
      rating: 4.7,
      reviewCount: 194,
      description: 'Precision thermal bloom drip brewer with brushed stainless steel housing and 12-cup borosilicate carafe.',
      stock: 35,
      featuredSection: 'love',
      isFlashSale: 1,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 6,
      imageUrl: '/src/assets/images/prod_coffee_brewer_1796679023287.jpg',
      isSponsored: 0,
      salesCount: 62,
      createdAt: '2026-11-21T14:15:00Z',
    },
    {
      id: 'prod-zenith-pot',
      name: 'Zenith Indoor Plant Pot',
      brand: 'Zenith',
      category: 'Home & Living',
      price: 34,
      originalPrice: 45,
      rating: 4.6,
      reviewCount: 145,
      description: 'Matte stoneware ceramic planter with integrated drainage tray, curated with lush indoor greenery.',
      stock: 64,
      featuredSection: 'love',
      isFlashSale: 0,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 5,
      imageUrl: '/src/assets/images/prod_plant_pot_1796684382955.jpg',
      isSponsored: 0,
      salesCount: 47,
      createdAt: '2026-11-22T08:45:00Z',
    },
    {
      id: 'prod-luxe-sunglasses',
      name: 'Luxe Polarized Sunglasses',
      brand: 'Vero',
      category: 'Accessories',
      price: 69,
      originalPrice: 99,
      rating: 4.8,
      reviewCount: 229,
      description: 'Hand-finished tortoiseshell acetate frame with optical-grade amber polarized UV400 lenses.',
      stock: 51,
      featuredSection: 'love',
      isFlashSale: 1,
      sellerId: 'seller-kemi',
      sellerName: 'Kemi Digital & Gadgets',
      affiliateCommissionPct: 8,
      imageUrl: '/src/assets/images/prod_sunglasses_1796684383372.jpg',
      isSponsored: 0,
      salesCount: 83,
      createdAt: '2026-11-23T11:20:00Z',
    },
    {
      id: 'prod-apple-watch-4',
      name: 'Apple Watch Series 4 GPS',
      brand: 'Apple',
      category: 'Wearables',
      price: 399,
      originalPrice: 449,
      rating: 4.4,
      reviewCount: 184,
      description: 'Redesigned from scratch with ECG heart rate sensing and digital crown haptics.',
      stock: 19,
      featuredSection: 'catalog',
      isFlashSale: 1,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 6,
      imageUrl: '/src/assets/images/prod_smartwatch_apex_1796679023339.jpg',
      isSponsored: 0,
      salesCount: 41,
      createdAt: '2026-11-24T09:10:00Z',
    },
    {
      id: 'prod-jbl-speaker',
      name: 'JBL Pulse 360 Speaker',
      brand: 'Insigni',
      category: 'Audio',
      price: 199,
      originalPrice: 239,
      rating: 5.0,
      reviewCount: 310,
      description: '360-degree immersive acoustic projection paired with ambient reactive LED light housing.',
      stock: 32,
      featuredSection: 'catalog',
      isFlashSale: 1,
      sellerId: 'seller-kemi',
      sellerName: 'Kemi Digital & Gadgets',
      affiliateCommissionPct: 7,
      imageUrl: '/src/assets/images/prod_speaker_pulse_1796684383554.jpg',
      isSponsored: 1,
      salesCount: 109,
      createdAt: '2026-11-25T15:00:00Z',
    },
    {
      id: 'prod-iphone-x',
      name: 'Apple iPhone X 128GB',
      brand: 'Apple',
      category: 'Cell Phones',
      price: 899,
      originalPrice: null,
      rating: 4.4,
      reviewCount: 512,
      description: 'Edge-to-edge Super Retina OLED display, surgical-grade stainless steel band, and dual OIS cameras.',
      stock: 14,
      featuredSection: 'catalog',
      isFlashSale: 0,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 5,
      imageUrl: '/src/assets/images/prod_smartphone_pro_1796684383182.jpg',
      isSponsored: 0,
      salesCount: 55,
      createdAt: '2026-11-26T12:00:00Z',
    },
    {
      id: 'prod-beats-studio',
      name: 'Beats Studio3 Headphones',
      brand: 'Sony',
      category: 'Audio',
      price: 459,
      originalPrice: 520,
      rating: 4.5,
      reviewCount: 276,
      description: 'Pure adaptive noise canceling with champagne gold acoustic drivers and 22-hour wireless playback.',
      stock: 22,
      featuredSection: 'both',
      isFlashSale: 1,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 8,
      imageUrl: '/src/assets/images/prod_headphones_luxe_1796679022861.jpg',
      isSponsored: 1,
      salesCount: 127,
      createdAt: '2026-11-27T16:40:00Z',
    },
    {
      id: 'prod-macbook-pro',
      name: 'Apple MacBook Pro 512GB SSD',
      brand: 'Apple',
      category: 'Computers & Tablets',
      price: 2499,
      originalPrice: null,
      rating: 4.9,
      reviewCount: 403,
      description: 'Precision machined space gray unibody, True Tone Retina panel, and ultra-fast PCIe flash storage.',
      stock: 9,
      featuredSection: 'catalog',
      isFlashSale: 0,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 5,
      imageUrl: '/src/assets/images/prod_laptop_pro_1796679023904.jpg',
      isSponsored: 0,
      salesCount: 28,
      createdAt: '2026-11-28T13:20:00Z',
    },
    {
      id: 'prod-ipad-pro',
      name: 'Apple iPad Pro 64GB',
      brand: 'Apple',
      category: 'Computers & Tablets',
      price: 899,
      originalPrice: null,
      rating: 5.0,
      reviewCount: 298,
      description: 'Liquid Retina ProMotion 120Hz display with all-screen architectural profile and magnetic pencil support.',
      stock: 17,
      featuredSection: 'catalog',
      isFlashSale: 0,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 5,
      imageUrl: '/src/assets/images/prod_tablet_pro_1796684383869.jpg',
      isSponsored: 0,
      salesCount: 39,
      createdAt: '2026-11-29T10:15:00Z',
    },
    {
      id: 'prod-homepod',
      name: 'Apple HomePod',
      brand: 'Apple',
      category: 'Audio',
      price: 399,
      originalPrice: null,
      rating: 4.3,
      reviewCount: 164,
      description: 'Spatial room-sensing acoustic array wrapped in seamless acoustic mesh fabric.',
      stock: 25,
      featuredSection: 'catalog',
      isFlashSale: 0,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 6,
      imageUrl: '/src/assets/images/prod_homepod_speaker_1796684397252.jpg',
      isSponsored: 0,
      salesCount: 24,
      createdAt: '2026-11-30T09:50:00Z',
    },
    {
      id: 'prod-jbuds-air',
      name: 'JBuds Air Wireless Bluetooth',
      brand: 'Samsung',
      category: 'Audio',
      price: 249,
      originalPrice: 289,
      rating: 5.0,
      reviewCount: 215,
      description: 'Compact studio-tuned true wireless earbuds with matte charging dock and 24-hour total charge.',
      stock: 48,
      featuredSection: 'catalog',
      isFlashSale: 1,
      sellerId: 'seller-kemi',
      sellerName: 'Kemi Digital & Gadgets',
      affiliateCommissionPct: 10,
      imageUrl: '/src/assets/images/prod_earbuds_wireless_1796684383964.jpg',
      isSponsored: 0,
      salesCount: 88,
      createdAt: '2026-12-01T11:30:00Z',
    },
    {
      id: 'prod-magic-mouse',
      name: 'Apple Magic Mouse',
      brand: 'Apple',
      category: 'Cell Phone Accessories',
      price: 99,
      originalPrice: null,
      rating: 4.4,
      reviewCount: 192,
      description: 'Low-profile Multi-Touch glass surface in space gray aluminum with rechargeable lithium battery.',
      stock: 56,
      featuredSection: 'catalog',
      isFlashSale: 0,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 6,
      imageUrl: '/src/assets/images/prod_magic_mouse_1796684397671.jpg',
      isSponsored: 0,
      salesCount: 61,
      createdAt: '2026-12-02T14:00:00Z',
    },
    {
      id: 'prod-canon-camera',
      name: 'Canon EOS R Mirrorless Kit',
      brand: 'Canon',
      category: 'Cameras & Camcorders',
      price: 1149,
      originalPrice: null,
      rating: 4.9,
      reviewCount: 138,
      description: 'Full-frame 30.3MP CMOS imaging system with RF 24-105mm lens and 4K UHD capture.',
      stock: 11,
      featuredSection: 'catalog',
      isFlashSale: 0,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 5,
      imageUrl: '/src/assets/images/prod_camera_eos_1796684397291.jpg',
      isSponsored: 0,
      salesCount: 19,
      createdAt: '2026-12-03T10:00:00Z',
    },
    {
      id: 'prod-studio-sneaker',
      name: 'Aero Knit Runner Sneakers',
      brand: 'Metra',
      category: 'Accessories',
      price: 145,
      originalPrice: 175,
      rating: 4.7,
      reviewCount: 167,
      description: 'Lightweight breathable slate mesh upper with sculpted dual-density comfort midsole.',
      stock: 38,
      featuredSection: 'catalog',
      isFlashSale: 0,
      sellerId: 'seller-kemi',
      sellerName: 'Kemi Digital & Gadgets',
      affiliateCommissionPct: 8,
      imageUrl: '/src/assets/images/prod_sneaker_knit_1796684396680.jpg',
      isSponsored: 0,
      salesCount: 73,
      createdAt: '2026-12-04T09:15:00Z',
    },
    {
      id: 'prod-utility-jacket',
      name: 'Obsidian Twill Overshirt',
      brand: 'Dyne',
      category: 'Accessories',
      price: 88,
      originalPrice: 115,
      rating: 4.6,
      reviewCount: 94,
      description: 'Heavyweight brushed organic cotton twill overshirt with matte snap hardware.',
      stock: 29,
      featuredSection: 'catalog',
      isFlashSale: 0,
      sellerId: 'owner',
      sellerName: 'Mega Store Official',
      affiliateCommissionPct: 7,
      imageUrl: '/src/assets/images/prod_jacket_overshirt_1796684396847.jpg',
      isSponsored: 0,
      salesCount: 51,
      createdAt: '2026-12-05T16:10:00Z',
    },
  ];

  const insertProd = db.prepare(`
    INSERT INTO products (
      id, name, brand, category, price, original_price, rating, review_count, description, stock,
      featured_section, is_flash_sale, flash_ends_at, flash_discount_pct, seller_id, seller_name,
      affiliate_commission_pct, platform_share_pct, artwork_type, image_url, is_sponsored, sales_count, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 10, 'image', ?, ?, ?, ?)
  `);
  const insertPriceHist = db.prepare(
    'INSERT INTO price_history (id, product_id, price, recorded_at) VALUES (?, ?, ?, ?)'
  );

  const flashExpiry = new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString();

  for (const p of productsSeed) {
    insertProd.run(
      p.id,
      p.name,
      p.brand,
      p.category,
      p.price,
      p.originalPrice,
      p.rating,
      p.reviewCount,
      p.description,
      p.stock,
      p.featuredSection,
      p.isFlashSale,
      p.isFlashSale ? flashExpiry : null,
      p.originalPrice ? Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100) : 0,
      p.sellerId,
      p.sellerName,
      p.affiliateCommissionPct,
      p.imageUrl,
      p.isSponsored,
      p.salesCount,
      p.createdAt
    );
    if (p.originalPrice) {
      insertPriceHist.run(`ph-${p.id}-1`, p.id, p.originalPrice, '2026-11-15T10:00:00Z');
      insertPriceHist.run(
        `ph-${p.id}-2`,
        p.id,
        Math.round((p.originalPrice + p.price) / 2),
        '2026-11-28T10:00:00Z'
      );
    }
    insertPriceHist.run(`ph-${p.id}-3`, p.id, p.price, p.createdAt);
  }

  // Existing Orders
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      id, user_id, customer_name, customer_email, customer_phone, kogi_zone, shipping_address,
      payment_method, payment_status, subtotal, delivery_fee, tax_amount, discount, total,
      platform_share_total, affiliate_commission_total, affiliate_code, promo_code, status,
      delivery_otp, delivery_agent_id, delivery_partner, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertOrderItem = db.prepare(`
    INSERT INTO order_items (id, order_id, product_id, name, price, quantity, seller_id, seller_name, platform_share, affiliate_commission)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertOrder.run(
    'MS-1048',
    null,
    'Sadiq Abdullahi',
    'sadiq.a@lokoja.ng',
    '+234 806 231 9944',
    'Lokoja (State Capital)',
    'Phase II Housing Estate, Ganaja Junction, Lokoja, Kogi State',
    'pay_on_delivery',
    'paid',
    283,
    3,
    0,
    42.45,
    243.55,
    28.3,
    13.93,
    'KEMI10',
    'ALEX15',
    'Delivered & Paid',
    '482910',
    'agent-musa',
    'Mega Store Express',
    '2026-12-05T14:22:00Z'
  );
  insertOrderItem.run('oi-1', 'MS-1048', 'prod-velvet-noir', 'Velvet Noir Eau De Parfum', 84, 1, 'owner', 'Mega Store Official', 8.4, 0);
  insertOrderItem.run('oi-2', 'MS-1048', 'prod-apex-watch', 'Apex Pro Smartwatch', 199, 1, 'seller-kemi', 'Kemi Digital & Gadgets', 19.9, 13.93);

  insertOrder.run(
    'MS-1049',
    null,
    'Grace Ojonugwa',
    'grace.o@anyigba.ng',
    '+234 812 880 1122',
    'Anyigba / Dekina',
    'Opposite KSU Main Gate, Anyigba, Kogi State',
    'pay_on_delivery',
    'pending',
    199,
    5,
    0,
    0,
    204,
    19.9,
    0,
    null,
    null,
    'Out for Delivery (Kogi)',
    '739104',
    'agent-musa',
    'Kogi Rapid Dispatch',
    '2026-12-06T11:05:00Z'
  );
  insertOrderItem.run('oi-3', 'MS-1049', 'prod-jbl-speaker', 'JBL Pulse 360 Speaker', 199, 1, 'seller-kemi', 'Kemi Digital & Gadgets', 19.9, 0);

  insertOrder.run(
    'MS-1050',
    null,
    'Ibrahim Bello',
    'ibrahim.b@okene.ng',
    '+234 703 551 7740',
    'Okene / Okehi / Ogori',
    'Total Junction, Okene Central, Kogi State',
    'pay_on_delivery',
    'pending',
    459,
    5,
    0,
    0,
    464,
    45.9,
    36.72,
    'KEMI10',
    null,
    'Pending Confirmation',
    '512883',
    'agent-musa',
    'Mega Store Express',
    '2026-12-07T09:40:00Z'
  );
  insertOrderItem.run('oi-4', 'MS-1050', 'prod-beats-studio', 'Beats Studio3 Headphones', 459, 1, 'owner', 'Mega Store Official', 45.9, 36.72);

  // Order Messages
  const insertOMsg = db.prepare(`
    INSERT INTO order_messages (
      id, order_id, recipient_id, recipient_name, buyer_name, buyer_phone, kogi_zone,
      delivery_address, summary, product_amount, delivery_fee, total_due_on_delivery,
      platform_share, affiliate_code, read, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertOMsg.run(
    'omsg-1',
    'MS-1050',
    'owner',
    'Mega Store Owner',
    'Ibrahim Bello',
    '+234 703 551 7740',
    'Okene / Okehi / Ogori',
    'Total Junction, Okene Central, Kogi State',
    '1x Beats Studio3 Headphones (₦459) + ₦5 Kogi Delivery',
    459,
    5,
    464,
    45.9,
    'KEMI10',
    0,
    '2026-12-07T09:40:00Z'
  );
  insertOMsg.run(
    'omsg-2',
    'MS-1049',
    'seller-kemi',
    'Kemi Digital & Gadgets',
    'Grace Ojonugwa',
    '+234 812 880 1122',
    'Anyigba / Dekina',
    'Opposite KSU Main Gate, Anyigba, Kogi State',
    '1x JBL Pulse 360 Speaker (₦199) + ₦5 Kogi Delivery',
    199,
    5,
    204,
    19.9,
    null,
    1,
    '2026-12-06T11:05:00Z'
  );

  // Group Buys, Auctions, Live Shopping, Ads, VIP Packages, Challenges, Todos, Settings
  const twoDaysLater = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
  db.prepare(
    `INSERT INTO group_buys (id, product_id, creator_id, creator_name, target_participants, group_price, expires_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`
  ).run('gb-1', 'prod-beats-studio', 'seller-kemi', 'Kemi Adeyemi', 3, 349, twoDaysLater, '2026-12-06T10:00:00Z');
  db.prepare(
    `INSERT INTO group_buy_participants (id, group_id, user_id, user_name, joined_at)
     VALUES ('gbp-1', 'gb-1', 'seller-kemi', 'Kemi Adeyemi', '2026-12-06T10:00:00Z')`
  ).run();

  db.prepare(
    `INSERT INTO auctions (id, product_id, seller_id, title, start_price, min_increment, current_bid, highest_bidder_id, highest_bidder_name, ends_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live', ?)`
  ).run(
    'auc-1',
    'prod-canon-camera',
    'owner',
    'Canon EOS R Mirrorless Collector Edition',
    850,
    25,
    875,
    'seller-kemi',
    'Kemi Adeyemi',
    twoDaysLater,
    '2026-12-06T08:00:00Z'
  );
  db.prepare(
    `INSERT INTO auction_bids (id, auction_id, user_id, user_name, amount, created_at)
     VALUES ('bid-1', 'auc-1', 'seller-kemi', 'Kemi Adeyemi', 875, '2026-12-06T12:00:00Z')`
  ).run();

  db.prepare(
    `INSERT INTO live_sessions (id, seller_id, seller_name, title, featured_product_id, promo_code, stream_url, viewer_count, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'live', ?)`
  ).run(
    'live-1',
    'seller-kemi',
    'Kemi Digital & Gadgets',
    'Unboxing Apex Pro Smartwatch & Audio Flash Showcase',
    'prod-apex-watch',
    'ALEX15',
    '',
    42,
    '2026-12-07T10:00:00Z'
  );
  db.prepare(
    `INSERT INTO live_comments (id, session_id, user_name, message, created_at)
     VALUES ('lc-1', 'live-1', 'Musa (Lokoja)', 'Does this deliver to Ganaja Junction today?', '2026-12-07T10:05:00Z')`
  ).run();

  db.prepare(
    `INSERT INTO ad_campaigns (id, seller_id, seller_name, product_id, placement, budget, duration_days, impressions, clicks, conversions, status, created_at)
     VALUES ('ad-1', 'seller-kemi', 'Kemi Digital & Gadgets', 'prod-apex-watch', 'homepage', 50, 14, 1420, 184, 21, 'approved', '2026-12-02T10:00:00Z')`
  ).run();

  db.prepare(
    `INSERT INTO vip_packages (id, name, price, duration_days, benefits_json, free_delivery_threshold) VALUES
     ('vip-silver', 'Mega Silver VIP', 9.99, 30, '["5% Member Discount","Priority Lokoja Support","1.5x Loyalty Points"]', 100),
     ('vip-gold', 'Mega Gold VIP', 19.99, 30, '["10% Member Discount","Early Flash Sale Access","Free Kogi Delivery (₦50+)","2x Loyalty Points"]', 50),
     ('vip-platinum', 'Mega Platinum VIP', 39.99, 90, '["15% Exclusive Deals","Zero Kogi Delivery Fees","Dedicated Concierge","3x Loyalty Points"]', 0)`
  ).run();

  db.prepare(
    `INSERT INTO reward_challenges (id, title, description, points_reward, target_orders) VALUES
     ('chg-1', 'First Kogi Delivery', 'Complete 1 order using Delivery Before Pay', 250, 1),
     ('chg-2', 'Flash Hunter', 'Claim 3 items from Mega Rush Flash Sales', 600, 3),
     ('chg-3', 'Mega Ambassador', 'Invite 2 shoppers or join 1 Mega Together group buy', 1000, 5)`
  ).run();

  db.prepare(
    `INSERT INTO platform_settings (key, value) VALUES
     ('platform_commission_pct', '10'),
     ('affiliate_activation_fee', '15'),
     ('hero_announcement', 'Delivery Before Pay Across Kogi State · Verified Multi-Vendor Marketplace'),
     ('tax_pct', '0')`
  ).run();

  db.prepare(
    `INSERT INTO todos (id, title, tag, completed, due) VALUES
     ('todo-1', 'Confirm Kogi State rider dispatch for #MS-1050 (Okene)', 'Orders', 0, 'Today'),
     ('todo-2', 'Boost ad campaign for Kemi Digital & Gadgets flash sale items', 'Marketing', 0, 'Today'),
     ('todo-3', 'Settle affiliate commission payout for KEMI10', 'Orders', 0, 'Tomorrow'),
     ('todo-4', 'Verify Lokoja & Anyigba rider pay-on-delivery settlements', 'Support', 1, 'Yesterday')`
  ).run();

  db.prepare(
    `INSERT INTO admin_messages (id, sender, email, subject, preview, time, unread) VALUES
     ('msg-1', 'Ibrahim Bello', 'ibrahim.b@okene.ng', 'Pay-on-Delivery confirmation for #MS-1050 (Okene)', 'Ordered Beats Studio3 Headphones. Please dispatch via Lokoja-Okene rider.', '14m ago', 1),
     ('msg-2', 'Kemi Digital & Gadgets', 'kemi@digitalhub.ng', 'New Flash Sale Upload + Ad Share Ready', 'Uploaded JBuds Air & Apex Watch to Flash Sales. 10% platform ad share active.', '2h ago', 1),
     ('msg-3', 'Lokoja Dispatch Hub', 'riders@megastore.com', 'Order #MS-1048 Delivered & Paid', 'Collected ₦243.55 (product + Lokoja delivery fee) on delivery from Sadiq Abdullahi.', '1d ago', 0)`
  ).run();
}

function seedExtendedData(db: DatabaseSync): void {
  const now = new Date().toISOString();

  // 1. Seed 8 Platform Charges (NGN)
  const chargeCount = (db.prepare('SELECT COUNT(*) as c FROM platform_charges').get() as { c: number }).c;
  if (chargeCount === 0) {
    const insCharge = db.prepare(
      `INSERT INTO platform_charges (key, label, category, enabled, mode, amount, currency, min_amount, max_amount, applies_when, description, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insCharge.run('customer_service_fee', 'Customer Platform / Service Fee', 'checkout', 1, 'percent', 2.5, 'NGN', 0.5, 25, 'all_orders', 'Transparent marketplace protection & service fee shown clearly before checkout.', now);
    insCharge.run('delivery_fee', 'Kogi Delivery Base & Weight Rule', 'delivery', 1, 'fixed', 3.0, 'NGN', 0, 50, 'non_platinum_orders', 'Zone-based delivery fee + weight tier across Kogi State LGAs.', now);
    insCharge.run('seller_commission', 'Seller Marketplace Commission', 'seller', 1, 'percent', 10.0, 'NGN', 0, 5000, 'completed_orders', 'Platform commission deducted from seller gross item sales.', now);
    insCharge.run('affiliate_registration_fee', 'Affiliate Membership Registration Fee', 'affiliate', 1, 'fixed', 15.0, 'NGN', 15, 15, 'affiliate_upgrade', 'Standard verified affiliate network activation fee.', now);
    insCharge.run('affiliate_premium_fee', 'Affiliate Premium Membership Fee', 'affiliate', 1, 'fixed', 39.0, 'NGN', 39, 39, 'premium_affiliate', 'Premium affiliate tier with +3% bonus commission & priority payouts.', now);
    insCharge.run('sponsored_product_ad_fee', 'Sponsored Product Advertising Fee', 'advertising', 1, 'fixed', 25.0, 'NGN', 10, 500, 'per_campaign', 'Per-campaign sponsored catalog boost fee.', now);
    insCharge.run('featured_store_ad_fee', 'Featured Store Advertising Fee', 'advertising', 1, 'fixed', 49.0, 'NGN', 20, 500, 'featured_store', 'Homepage Verified Vendor Spotlight placement fee.', now);
    insCharge.run('promotional_campaign_fee', 'Promotional Campaign Fee', 'advertising', 1, 'fixed', 19.0, 'NGN', 5, 300, 'flash_or_banner', 'Homepage promotional hero banner or flash sale boost fee.', now);
  }

  // 2. Seed Kogi Delivery Zones
  const zoneCount = (db.prepare('SELECT COUNT(*) as c FROM delivery_zones').get() as { c: number }).c;
  if (zoneCount === 0) {
    const zones = [
      ['lokoja', 'Lokoja (State Capital)', 3, 0.5, 'Same Day (2-4 hrs)'],
      ['ajaokuta', 'Ajaokuta / Adogo', 4, 0.6, 'Same Day (3-6 hrs)'],
      ['obajana', 'Obajana / Kabba-Bunu', 5, 0.75, 'Next Morning'],
      ['okene', 'Okene / Okehi / Ogori', 5, 0.75, 'Next Morning'],
      ['koton', 'Koton-Karfe (Kogi LGA)', 4, 0.6, 'Same Day'],
      ['anyigba', 'Anyigba / Dekina', 5, 0.75, 'Next Day'],
      ['idah', 'Idah / Igalamela', 6, 0.9, 'Next Day'],
      ['ankpa', 'Ankpa / Omala / Olamaboro', 6, 0.9, 'Next Day'],
      ['yagba', 'Isanlu / Yagba East & West', 6, 0.9, '1-2 Days'],
      ['bassa', 'Bassa / Oguma', 5, 0.75, 'Next Day'],
    ];
    const insZone = db.prepare(
      'INSERT INTO delivery_zones (id, name, state, base_fee, per_kg_fee, eta, is_active) VALUES (?, ?, ?, ?, ?, ?, 1)'
    );
    for (const [id, name, fee, pkg, eta] of zones) {
      insZone.run(id, name, 'Kogi State', fee, pkg, eta);
    }
  }

  // 3. Seed Affiliate Plans (NGN)
  const planCount = (db.prepare('SELECT COUNT(*) as c FROM affiliate_plans').get() as { c: number }).c;
  if (planCount === 0) {
    const insPlan = db.prepare(
      'INSERT INTO affiliate_plans (id, name, tier, price, currency, commission_bonus_pct, benefits_json, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
    );
    insPlan.run('aff-free', 'Starter Affiliate (Free)', 'free', 0, 'NGN', 0, JSON.stringify(['Browse public affiliate catalog', 'Track clicks & orders in real time', '14-day attribution window']));
    insPlan.run('aff-standard', 'Standard Verified Affiliate', 'standard', 15, 'NGN', 1, JSON.stringify(['+1% commission bonus across products', 'Verified Affiliate badge', 'Custom product tracking links', 'Paystack bank payouts enabled']));
    insPlan.run('aff-premium', 'Premium Pro Affiliate', 'premium', 39, 'NGN', 3, JSON.stringify(['+3% commission boost on all eligible items', 'Priority same-day payout approvals', 'Early access to Flash Sale promos', 'Dedicated campaign analytics']));
  }

  // 4. Marketing Integrations default row
  db.prepare(
    `INSERT OR IGNORE INTO marketing_integrations (id, adsense_pub_id, adsense_slot_id, adsense_approved, meta_pixel_id, ga4_id, gtm_id, updated_at)
     VALUES ('default', '', '', 0, '', '', '', ?)`
  ).run(now);

  // 5. Seed Bank Transfer Instructions, Guest Checkout & PWA Banner settings in platform_settings
  db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('bank_transfer_bank', 'Moniepoint Microfinance Bank / Zenith Bank')").run();
  db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('bank_transfer_account_name', 'Mega Store Official Marketplace')").run();
  db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('bank_transfer_account_number', '8025550199')").run();
  db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('guest_checkout_enabled', '1')").run();
  db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('pwa_install_prompt_enabled', '1')").run();
  db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('pwa_prompt_title', 'Enjoy a Better Shopping Experience!')").run();
  db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('pwa_prompt_message', 'Install the Mega Store app for instant deal alerts, live Kogi order tracking, and one-tap Naira checkout.')").run();
  db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('pwa_promo_banner', 'Install Mega Store App for Faster Shopping & Instant Deal Alerts')").run();

  // 6. Seed Categories (18 major departments + existing catalog categories, preserving custom ones)
  const insCat = db.prepare(
    `INSERT OR IGNORE INTO categories (id, name, slug, parent_id, image_url, description, sort_order, is_active, created_at)
     VALUES (?, ?, ?, NULL, ?, ?, ?, 1, ?)`
  );
  const defaultCats: Array<[string, string, string, string, string, number]> = [
    ['cat-phones', 'Phones and Tablets', 'phones', '/src/assets/images/prod_smartphone_pro_1796684383182.jpg', 'Smartphones, tablets, wearables & mobile gear', 1],
    ['cat-electronics', 'Electronics', 'electronics', '/src/assets/images/prod_headphones_luxe_1796679022861.jpg', 'Audio, TVs, cameras, speakers & smart gadgets', 2],
    ['cat-computing', 'Computing', 'computing', '/src/assets/images/prod_laptop_pro_1796679023904.jpg', 'MacBooks, laptops, desktops & peripherals', 3],
    ['cat-home-office', 'Home and Office', 'home-office', '/src/assets/images/prod_plant_pot_1796684382955.jpg', 'Home decor, desk essentials & office gear', 4],
    ['cat-fashion', 'Fashion', 'fashion', '/src/assets/images/prod_sneaker_knit_1796684396680.jpg', 'Sneakers, apparel, eyewear & lifestyle fashion', 5],
    ['cat-womens-fashion', "Women's Fashion", 'womens-fashion', '/src/assets/images/hero_slide_lady_fashion_1796683089860.jpg', 'Dresses, handbags, heels & women apparel', 6],
    ['cat-mens-fashion', "Men's Fashion", 'mens-fashion', '/src/assets/images/prod_jacket_overshirt_1796684396847.jpg', 'Shirts, sneakers, watches & menswear', 7],
    ['cat-appliances', 'Appliances', 'appliances', '/src/assets/images/prod_coffee_brewer_1796679023287.jpg', 'Coffee brewers, kitchen & home appliances', 8],
    ['cat-supermarket', 'Supermarket', 'supermarket', '/src/assets/images/hero_slide_products_clean_2_1796683090581.jpg', 'Groceries, household packs & pantry staples', 9],
    ['cat-beauty', 'Health and Beauty', 'health-beauty', '/src/assets/images/prod_perfume_velvet_1796679023639.jpg', 'Skincare, fragrances, wellness & grooming', 10],
    ['cat-baby', 'Baby Products', 'baby-products', '/src/assets/images/prod_plant_pot_1796684382955.jpg', 'Baby care, feeding, strollers & diapers', 11],
    ['cat-gaming', 'Gaming', 'gaming', '/src/assets/images/prod_speaker_pulse_1796684383554.jpg', 'Consoles, gaming audio & RGB peripherals', 12],
    ['cat-sports', 'Sports', 'sports', '/src/assets/images/prod_smartwatch_apex_1796679023339.jpg', 'Fitness trackers, runners & training gear', 13],
    ['cat-automotive', 'Automotive', 'automotive', '/src/assets/images/hero_slide_products_clean_1_1796683089229.jpg', 'Car electronics, chargers & auto care', 14],
    ['cat-accessories', 'Accessories', 'accessories', '/src/assets/images/prod_sunglasses_1796684383372.jpg', 'Sunglasses, mice, watches & everyday carry', 15],
    ['cat-power', 'Power and Electrical', 'power-electrical', '/src/assets/images/prod_powerbank_pack_1796684397680.jpg', 'Powerbanks, inverters, solar & surge protectors', 16],
    ['cat-furniture', 'Furniture', 'furniture', '/src/assets/images/hero_slide_market_hub_1796683090185.jpg', 'Living room, bedroom & ergonomic office chairs', 17],
    ['cat-toys', 'Toys and Games', 'toys-games', '/src/assets/images/prod_homepod_speaker_1796684397252.jpg', 'Board games, educational kits & family fun', 18],
  ];
  for (const [id, name, slug, img, desc, order] of defaultCats) {
    insCat.run(id, name, slug, img, desc, order, now);
  }

  // 7. Seed Promotions & Coupons
  const promoCount = (db.prepare('SELECT COUNT(*) as c FROM promotions').get() as { c: number }).c;
  if (promoCount === 0) {
    const insPromo = db.prepare(
      `INSERT INTO promotions (id, title, subtitle, type, code, discount_pct, discount_amount, min_order_amount, target_category, banner_image_url, start_at, end_at, usage_limit, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    );
    const future30d = new Date(Date.now() + 30 * 86400000).toISOString();
    const future7d = new Date(Date.now() + 7 * 86400000).toISOString();
    insPromo.run('promo-alex15', 'Welcome Coupon 15% Off', 'Apply code ALEX15 on orders from ₦100', 'coupon', 'ALEX15', 15, 0, 100, '', '', now, future30d, 0, now);
    insPromo.run('promo-kogi10', 'Kogi Celebration 10% Off', 'Instant 10% discount code KOGI10 at checkout', 'coupon', 'KOGI10', 10, 0, 50, '', '', now, future30d, 0, now);
    insPromo.run('promo-b2g1', 'Buy 2 Get 1 Free Accessories & Audio', 'Add 3+ qualifying items in Accessories or Audio and pay for 2', 'buy2get1', 'BUY2GET1', 0, 0, 0, 'Accessories', '', now, future7d, 0, now);
    insPromo.run('promo-holiday', 'Kogi Season Flash & Holiday Sale', 'Special markdowns across Wearables, Fragrance & Electronics', 'holiday', '', 12, 0, 150, 'Wearables', '', now, future7d, 0, now);
  }

  // 8. Seed Homepage Sections
  const hpCount = (db.prepare('SELECT COUNT(*) as c FROM homepage_sections').get() as { c: number }).c;
  if (hpCount === 0) {
    const insHp = db.prepare(
      `INSERT INTO homepage_sections (section_key, title, subtitle, is_enabled, sort_order, badge_text) VALUES (?, ?, ?, 1, ?, ?)`
    );
    const sections = [
      ['flash_sales', 'Flash Sales', 'Limited-time Naira markdowns with live countdown', 1, 'LIVE NOW'],
      ['featured_categories', 'Featured Departments', 'Explore verified departments across electronics, fashion & home', 2, ''],
      ['buy2_get1', 'Buy 2 Get 1 Free & Multi-Buy', 'Automatic bundle savings on qualifying marketplace items', 3, 'BUY 2 GET 1'],
      ['trending_products', 'Trending Now', 'Most-viewed and fastest-moving picks this week', 4, 'HOT'],
      ['best_selling', 'Best-Selling Products', 'Top-purchased favourites across Lokoja & Kogi State', 5, 'TOP PICKS'],
      ['sponsored_products', 'Sponsored Spotlight', 'Promoted listings from verified marketplace merchants', 6, 'SPONSORED'],
      ['customer_favourites', 'Customer Favourites', 'Highest-rated picks loved by verified buyers', 7, '4.8+ RATED'],
      ['new_arrivals', 'New Arrivals', 'Freshly stocked gadgets, fashion, beauty & appliances', 8, 'NEW'],
      ['official_brands', 'Official Brand Stores', 'Shop directly from verified flagship stores & vendors', 9, 'VERIFIED'],
      ['holiday_sales', 'Holiday & Seasonal Sales', 'Festive price drops & Kogi celebration deals', 10, 'SEASONAL'],
      ['recommended', 'Recommended For You', 'Tailored marketplace selections based on top categories', 11, ''],
      ['recently_viewed', 'Recently Viewed Products', 'Pick up right where you left off', 12, ''],
      ['special_offers', 'Special Offers & Coupons', 'Claim active discount codes and limited-time bundles', 13, 'COUPONS'],
      ['customer_reviews', 'Verified Customer Reviews', 'Real ratings from buyers across Nigeria', 14, 'TRUSTED'],
    ] as const;
    for (const [k, t, s, o, b] of sections) {
      insHp.run(k, t, s, o, b);
    }
  }

  // 9. Seed Affiliate Links & Commissions for KEMI10
  const linkCount = (db.prepare('SELECT COUNT(*) as c FROM affiliate_links').get() as { c: number }).c;
  if (linkCount === 0) {
    db.prepare(
      `INSERT OR IGNORE INTO affiliate_links (id, user_id, product_id, tracking_code, commission_pct, status, clicks_count, conversions_count, created_at)
       VALUES
       ('alink-1', 'seller-kemi', 'prod-apex-watch', 'KEMI10-APEX', 7, 'active', 48, 4, ?),
       ('alink-2', 'seller-kemi', 'prod-beats-studio', 'KEMI10-BEATS', 8, 'active', 31, 2, ?)`
    ).run(now, now);

    db.prepare(
      `INSERT OR IGNORE INTO affiliate_commissions (id, affiliate_user_id, order_id, suborder_id, product_id, order_total, commission_pct, amount, status, unlock_at, approved_at, created_at)
       VALUES
       ('acomm-1', 'seller-kemi', 'MS-1048', 'sub-MS-1048-seller-kemi', 'prod-apex-watch', 199, 7, 13.93, 'available', ?, ?, '2026-12-05T14:22:00Z'),
       ('acomm-2', 'seller-kemi', 'MS-1050', 'sub-MS-1050-owner', 'prod-beats-studio', 459, 8, 36.72, 'pending', ?, NULL, '2026-12-07T09:40:00Z')`
    ).run(now, now, new Date(Date.now() + 3 * 86400000).toISOString());
  }

  // 10. Backfill Seller Suborders, Shipments & Tracking Events for seeded orders
  const subCount = (db.prepare('SELECT COUNT(*) as c FROM seller_suborders').get() as { c: number }).c;
  if (subCount === 0) {
    db.prepare(
      `INSERT INTO seller_suborders (id, order_id, seller_id, seller_name, items_json, subtotal, delivery_fee, platform_commission, seller_net, status, tracking_code, courier_id, courier_name, created_at, updated_at)
       VALUES (?, 'MS-1048', 'seller-kemi', 'Kemi Digital & Gadgets', ?, 199, 3, 19.9, 179.1, 'Delivered', 'MEGA-2026-1048KEMI', 'agent-musa', 'Musa Ibrahim (Kogi Dispatch Rider)', '2026-12-05T14:22:00Z', '2026-12-06T16:00:00Z')`
    ).run('sub-MS-1048-seller-kemi', JSON.stringify([{ productId: 'prod-apex-watch', name: 'Apex Pro Smartwatch', price: 199, quantity: 1 }]));
    db.prepare("UPDATE orders SET tracking_code = 'MEGA-2026-1048KEMI', invoice_number = 'INV-MS-1048', payment_verified = 1 WHERE id = 'MS-1048'").run();

    db.prepare(
      `INSERT INTO shipments (id, order_id, suborder_id, tracking_code, seller_id, customer_email, kogi_zone, shipping_address, status, courier_id, courier_name, courier_phone, gps_active, estimated_delivery_at, delivered_at, created_at, updated_at)
       VALUES ('shp-1048', 'MS-1048', 'sub-MS-1048-seller-kemi', 'MEGA-2026-1048KEMI', 'seller-kemi', 'sadiq.a@lokoja.ng', 'Lokoja (State Capital)', 'Phase II Housing Estate, Ganaja Junction, Lokoja, Kogi State', 'Delivered', 'agent-musa', 'Musa Ibrahim (Kogi Dispatch Rider)', '+234 805 771 2201', 0, '2026-12-06T18:00:00Z', '2026-12-06T16:00:00Z', '2026-12-05T14:22:00Z', '2026-12-06T16:00:00Z')`
    ).run();

    const steps1048 = [
      ['order_placed', 'Order Placed', 'Lokoja Portal', 'Order submitted by Sadiq Abdullahi', '2026-12-05T14:22:00Z'],
      ['payment_confirmed', 'Payment Confirmed', 'Kogi Delivery-Before-Pay', 'Verified POD commitment', '2026-12-05T14:23:00Z'],
      ['order_accepted', 'Order Accepted', 'Kemi Digital & Gadgets', 'Seller confirmed availability', '2026-12-05T15:00:00Z'],
      ['processing', 'Processing', 'Kemi Warehouse, Lokoja', 'Packed and sealed', '2026-12-05T16:30:00Z'],
      ['ready_for_dispatch', 'Ready for Dispatch', 'Lokoja Hub', 'Handed to rider manifest', '2026-12-06T08:00:00Z'],
      ['dispatched', 'Dispatched', 'Lokoja Central Dispatch', 'Musa Ibrahim picked up parcel', '2026-12-06T09:15:00Z'],
      ['in_transit', 'In Transit', 'Muritala Mohammed Way, Lokoja', 'En route toward Ganaja Junction', '2026-12-06T11:30:00Z'],
      ['out_for_delivery', 'Out for Delivery', 'Ganaja Junction, Lokoja', 'Rider 10 minutes away', '2026-12-06T15:20:00Z'],
      ['delivered', 'Delivered', 'Phase II Estate, Lokoja', 'Signed and paid on delivery', '2026-12-06T16:00:00Z'],
    ];
    const insTe = db.prepare(
      'INSERT INTO tracking_events (id, shipment_id, tracking_code, step_key, step_label, location_text, note, actor_role, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    steps1048.forEach((st, idx) => {
      insTe.run(`te-1048-${idx}`, 'shp-1048', 'MEGA-2026-1048KEMI', st[0], st[1], st[2], st[3], 'seller', 'Mega Store Express', st[4]);
    });

    db.prepare(
      `INSERT INTO seller_suborders (id, order_id, seller_id, seller_name, items_json, subtotal, delivery_fee, platform_commission, seller_net, status, tracking_code, courier_id, courier_name, created_at, updated_at)
       VALUES (?, 'MS-1049', 'seller-kemi', 'Kemi Digital & Gadgets', ?, 199, 5, 19.9, 179.1, 'Out for Delivery', 'MEGA-2026-1049KEMI', 'agent-musa', 'Musa Ibrahim (Kogi Dispatch Rider)', '2026-12-06T11:05:00Z', '2026-12-07T08:40:00Z')`
    ).run('sub-MS-1049-seller-kemi', JSON.stringify([{ productId: 'prod-jbl-speaker', name: 'JBL Pulse 360 Speaker', price: 199, quantity: 1 }]));
    db.prepare("UPDATE orders SET tracking_code = 'MEGA-2026-1049KEMI', invoice_number = 'INV-MS-1049' WHERE id = 'MS-1049'").run();
    db.prepare(
      `INSERT INTO shipments (id, order_id, suborder_id, tracking_code, seller_id, customer_email, kogi_zone, shipping_address, status, courier_id, courier_name, courier_phone, gps_active, estimated_delivery_at, created_at, updated_at)
       VALUES ('shp-1049', 'MS-1049', 'sub-MS-1049-seller-kemi', 'MEGA-2026-1049KEMI', 'seller-kemi', 'grace.o@anyigba.ng', 'Anyigba / Dekina', 'Opposite KSU Main Gate, Anyigba, Kogi State', 'Out for Delivery', 'agent-musa', 'Musa Ibrahim (Kogi Dispatch Rider)', '+234 805 771 2201', 0, '2026-12-08T14:00:00Z', '2026-12-06T11:05:00Z', '2026-12-07T08:40:00Z')`
    ).run();
    const steps1049 = [
      ['order_placed', 'Order Placed', 'Anyigba Portal', 'Order submitted by Grace Ojonugwa', '2026-12-06T11:05:00Z'],
      ['order_accepted', 'Order Accepted', 'Kemi Digital & Gadgets', 'Tracking code assigned', '2026-12-06T12:15:00Z'],
      ['processing', 'Processing', 'Lokoja Fulfillment', 'Quality tested & packed', '2026-12-06T14:00:00Z'],
      ['ready_for_dispatch', 'Ready for Dispatch', 'Lokoja Dispatch Hub', 'Assigned to Anyigba express van', '2026-12-07T06:30:00Z'],
      ['dispatched', 'Dispatched', 'Ajaokuta-Anyigba Highway', 'Dispatched via Kogi Rapid Dispatch', '2026-12-07T07:10:00Z'],
      ['in_transit', 'In Transit', 'Itobe Bridge Checkpoint', 'Cleared transit hub toward Dekina', '2026-12-07T08:05:00Z'],
      ['out_for_delivery', 'Out for Delivery', 'Anyigba Main Road', 'Rider heading to KSU Main Gate', '2026-12-07T08:40:00Z'],
    ];
    steps1049.forEach((st, idx) => {
      insTe.run(`te-1049-${idx}`, 'shp-1049', 'MEGA-2026-1049KEMI', st[0], st[1], st[2], st[3], 'delivery_agent', 'Musa Ibrahim', st[4]);
    });

    db.prepare(
      `INSERT INTO seller_suborders (id, order_id, seller_id, seller_name, items_json, subtotal, delivery_fee, platform_commission, seller_net, status, tracking_code, created_at, updated_at)
       VALUES (?, 'MS-1050', 'owner', 'Mega Store Official', ?, 459, 5, 45.9, 413.1, 'New Orders', NULL, '2026-12-07T09:40:00Z', '2026-12-07T09:40:00Z')`
    ).run('sub-MS-1050-owner', JSON.stringify([{ productId: 'prod-beats-studio', name: 'Beats Studio3 Headphones', price: 459, quantity: 1 }]));
    db.prepare("UPDATE orders SET invoice_number = 'INV-MS-1050' WHERE id = 'MS-1050'").run();
  }

  // 11. Seed default Flash Announcement & Internal Ad Banner
  const annCount = (db.prepare('SELECT COUNT(*) as c FROM flash_announcements').get() as { c: number }).c;
  if (annCount === 0) {
    db.prepare(
      `INSERT INTO flash_announcements (id, headline, content, image_url, cta_label, cta_url, audience, placement, publish_at, expiry_at, max_impressions_per_user, is_active, created_at)
       VALUES ('ann-1', 'Kogi State Flash Clearance & Same-Day Dispatch', 'Order before 2 PM for same-day Lokoja Delivery Before Pay, verified Bank Transfer, or Paystack checkout.', '', 'Shop Flash Sales', '#categories', 'all', 'top_banner', ?, ?, 5, 1, ?)`
    ).run(now, new Date(Date.now() + 30 * 86400000).toISOString(), now);
  }

  const bannerCount = (db.prepare('SELECT COUNT(*) as c FROM ad_banners').get() as { c: number }).c;
  if (bannerCount === 0) {
    db.prepare(
      `INSERT INTO ad_banners (id, title, subtitle, image_url, cta_label, target_url, placement, seller_id, package_type, fee_paid, impressions, clicks, is_active, expires_at, created_at)
       VALUES ('ban-1', 'Become a Verified Mega Store Affiliate Partner', 'Promote top-selling gadgets & fashion items and earn automated 5%-30% commissions in Naira (₦) on every confirmed sale.', '/src/assets/images/prod_headphones_luxe_1796679022861.jpg', 'Join Affiliate Network', '#seller-hub', 'homepage_banner', 'owner', 'promotional_banner', 0, 120, 14, 1, ?, ?)`
    ).run(new Date(Date.now() + 60 * 86400000).toISOString(), now);
  }
}
