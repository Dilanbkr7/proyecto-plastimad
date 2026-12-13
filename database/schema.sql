-- PLASTIMAD: esquema relacional para MySQL 8.0.16 o superior.
-- Crea la base y todas las tablas del sistema. Se puede ejecutar varias veces:
-- solo crea lo que falta y no borra datos.
-- Las fechas se guardan en UTC (la conexión del backend usa time_zone '+00:00').

CREATE DATABASE IF NOT EXISTS plastimad
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE plastimad;

-- Cuentas (clientes y administrador)
CREATE TABLE IF NOT EXISTS users (
  id            CHAR(36)     NOT NULL,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(200) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'customer',
  phone         VARCHAR(40)  NOT NULL DEFAULT '',
  company       VARCHAR(120) NOT NULL DEFAULT '',
  active        BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY users_email_unique (email),
  CONSTRAINT users_role_check CHECK (role IN ('customer', 'administrator'))
) ENGINE=InnoDB;

-- Sesiones abiertas: solo se guarda el hash SHA-256 del token
CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64)    NOT NULL,
  user_id    CHAR(36)    NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token_hash),
  KEY session_user_idx (user_id),
  CONSTRAINT sessions_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Enlaces para restablecer la contraseña (caducan a los 30 minutos)
CREATE TABLE IF NOT EXISTS reset_tokens (
  token_hash CHAR(64)    NOT NULL,
  user_id    CHAR(36)    NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  PRIMARY KEY (token_hash),
  CONSTRAINT reset_tokens_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Límite de intentos (inicio de sesión, registro, compras)
CREATE TABLE IF NOT EXISTS rate_limits (
  `key`    CHAR(64)    NOT NULL,
  attempts INT         NOT NULL,
  reset_at DATETIME(3) NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB;

-- Catálogo de productos (precios en centavos)
CREATE TABLE IF NOT EXISTS products (
  id          CHAR(36)     NOT NULL,
  name        VARCHAR(255) NOT NULL,
  description TEXT         NOT NULL,
  category    VARCHAR(255) NOT NULL,
  price_cents INT          NOT NULL,
  unit        VARCHAR(30)  NOT NULL DEFAULT 'unidad',
  colors      JSON         NOT NULL DEFAULT (JSON_ARRAY('Negro carbón', 'Tomate', 'Celeste')),
  sizes       JSON         NOT NULL DEFAULT (JSON_ARRAY('S', 'M', 'L')),
  model_url   VARCHAR(500) NOT NULL DEFAULT '/models/maceta.glb',
  image_url   VARCHAR(500) NOT NULL DEFAULT '',
  active      BOOLEAN      NOT NULL DEFAULT TRUE,
  demo        BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  length_cm   DOUBLE       NULL,
  width_cm    DOUBLE       NULL,
  height_cm   DOUBLE       NULL,
  featured    BOOLEAN      NOT NULL DEFAULT FALSE,
  -- Solo un producto destacado a la vez: la columna vale 1 si está destacado y
  -- NULL si no; el índice único admite muchos NULL pero un solo 1.
  featured_key TINYINT AS (IF(featured, 1, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY single_featured_product (featured_key),
  CONSTRAINT products_price_check  CHECK (price_cents >= 0),
  CONSTRAINT products_length_check CHECK (length_cm IS NULL OR (length_cm > 0 AND length_cm <= 1000)),
  CONSTRAINT products_width_check  CHECK (width_cm IS NULL OR (width_cm > 0 AND width_cm <= 1000)),
  CONSTRAINT products_height_check CHECK (height_cm IS NULL OR (height_cm > 0 AND height_cm <= 1000))
) ENGINE=InnoDB;

-- Foto y modelo 3D subidos desde el panel
CREATE TABLE IF NOT EXISTS product_media (
  product_id   CHAR(36)     NOT NULL,
  kind         VARCHAR(10)  NOT NULL,
  content_type VARCHAR(100) NOT NULL,
  data         LONGBLOB     NOT NULL,
  bytes        INT          NOT NULL,
  updated_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (product_id, kind),
  CONSTRAINT product_media_product_fk FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT product_media_kind_check  CHECK (kind IN ('model', 'image')),
  CONSTRAINT product_media_bytes_check CHECK (bytes > 0)
) ENGINE=InnoDB;

-- Análisis con IA y propuestas guardadas en pedidos
CREATE TABLE IF NOT EXISTS analyses (
  id          CHAR(36)    NOT NULL,
  user_id     CHAR(36)    NOT NULL,
  image       LONGBLOB    NOT NULL,
  context     TEXT        NOT NULL,
  result      JSON        NOT NULL,
  total_cents INT         NOT NULL,
  created_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT analyses_user_fk FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT analyses_total_check CHECK (total_cents >= 0)
) ENGINE=InnoDB;

-- Pedidos y solicitudes
CREATE TABLE IF NOT EXISTS requests (
  id                    CHAR(36)     NOT NULL,
  user_id               CHAR(36)     NOT NULL,
  product_id            CHAR(36)     NULL,
  analysis_id           CHAR(36)     NULL,
  title                 VARCHAR(255) NOT NULL,
  description           TEXT         NOT NULL,
  quantity              INT          NOT NULL,
  color                 VARCHAR(60)  NOT NULL DEFAULT '',
  size                  VARCHAR(60)  NOT NULL DEFAULT '',
  finish                VARCHAR(60)  NOT NULL DEFAULT '',
  unit_price_cents      INT          NOT NULL DEFAULT 0,
  estimated_total_cents INT          NOT NULL DEFAULT 0,
  status                VARCHAR(20)  NOT NULL DEFAULT 'new',
  created_at            DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at            DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  product_snapshot      JSON         NULL,
  delivery              JSON         NULL,
  payment_method        VARCHAR(10)  NULL,
  checkout_key          CHAR(36)     NULL,
  items                 JSON         NULL,
  rating                TINYINT      NULL,
  rated_at              DATETIME(3)  NULL,
  PRIMARY KEY (id),
  KEY request_owner_idx (user_id, created_at DESC),
  -- MySQL permite varios NULL en un índice único: solo se controla cuando hay checkout_key.
  UNIQUE KEY checkout_once_idx (user_id, checkout_key),
  CONSTRAINT requests_user_fk     FOREIGN KEY (user_id)     REFERENCES users (id),
  CONSTRAINT requests_product_fk  FOREIGN KEY (product_id)  REFERENCES products (id),
  CONSTRAINT requests_analysis_fk FOREIGN KEY (analysis_id) REFERENCES analyses (id),
  CONSTRAINT requests_quantity_check CHECK (quantity BETWEEN 1 AND 10000),
  CONSTRAINT requests_status_check CHECK (status IN ('new', 'reviewing', 'quoted', 'confirmed', 'preparing', 'shipped', 'delivered', 'closed', 'cancelled')),
  CONSTRAINT requests_payment_check CHECK (payment_method IS NULL OR payment_method = 'cod'),
  CONSTRAINT requests_rating_check CHECK (rating IS NULL OR rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

-- Conversación y cambios de estado de cada pedido
CREATE TABLE IF NOT EXISTS request_events (
  id         CHAR(36)    NOT NULL,
  request_id CHAR(36)    NOT NULL,
  author_id  CHAR(36)    NOT NULL,
  message    TEXT        NOT NULL,
  status     VARCHAR(20) NULL,
  internal   BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `system`   BOOLEAN     NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id),
  CONSTRAINT request_events_request_fk FOREIGN KEY (request_id) REFERENCES requests (id) ON DELETE CASCADE,
  CONSTRAINT request_events_author_fk  FOREIGN KEY (author_id)  REFERENCES users (id)
) ENGINE=InnoDB;

-- Quejas y sugerencias
CREATE TABLE IF NOT EXISTS feedback (
  id         CHAR(36)     NOT NULL,
  user_id    CHAR(36)     NOT NULL,
  kind       VARCHAR(20)  NOT NULL,
  subject    VARCHAR(255) NOT NULL,
  message    TEXT         NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'open',
  response   TEXT         NOT NULL DEFAULT (''),
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT feedback_user_fk FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT feedback_kind_check   CHECK (kind IN ('complaint', 'suggestion')),
  CONSTRAINT feedback_status_check CHECK (status IN ('open', 'reviewing', 'resolved'))
) ENGINE=InnoDB;

-- Conversación con el asistente
CREATE TABLE IF NOT EXISTS chat_messages (
  id         CHAR(36)    NOT NULL,
  user_id    CHAR(36)    NOT NULL,
  role       VARCHAR(20) NOT NULL,
  content    TEXT        NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY chat_owner_idx (user_id, created_at),
  CONSTRAINT chat_messages_user_fk FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT chat_messages_role_check CHECK (role IN ('user', 'assistant'))
) ENGINE=InnoDB;

-- Registro de acciones (user.created, auth.login, product.create...)
CREATE TABLE IF NOT EXISTS audit (
  id         CHAR(36)     NOT NULL,
  actor_id   CHAR(36)     NULL,
  action     VARCHAR(100) NOT NULL,
  target_id  CHAR(36)     NULL,
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY audit_login_idx (actor_id, action, created_at DESC),
  CONSTRAINT audit_actor_fk FOREIGN KEY (actor_id) REFERENCES users (id)
) ENGINE=InnoDB;

-- Trabajos de la propuesta con IA
CREATE TABLE IF NOT EXISTS personalization_jobs (
  id            CHAR(36)    NOT NULL,
  owner_hash    VARCHAR(64) NOT NULL,
  phase         VARCHAR(20) NOT NULL,
  source_image  LONGBLOB    NULL,
  result_image  LONGBLOB    NULL,
  preference    JSON        NOT NULL,
  excluded      JSON        NOT NULL DEFAULT (JSON_ARRAY()),
  selection     JSON        NULL,
  reason        TEXT        NULL,
  event_id      VARCHAR(255) NULL,
  error_message TEXT        NULL,
  lease_until   DATETIME(3) NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at    DATETIME(3) NOT NULL,
  -- Un solo trabajo activo por persona: vale owner_hash mientras está en
  -- 'selecting' o 'generating', y NULL en las demás fases.
  active_owner  VARCHAR(64) AS (IF(phase IN ('selecting', 'generating'), owner_hash, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY personalization_one_active (active_owner),
  KEY personalization_expiry (expires_at),
  CONSTRAINT personalization_phase_check CHECK (phase IN ('selecting', 'generating', 'ready', 'error'))
) ENGINE=InnoDB;
