-- ──────────────────────────────────────────────────────────────────────────
--  Autos El Prado — Script de inicialización
-- ──────────────────────────────────────────────────────────────────────────

USE autoprado_db;

-- ── Tabla: usuario ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS usuario (
    id               INT          NOT NULL AUTO_INCREMENT,
    nombre           VARCHAR(120) NOT NULL,
    correo           VARCHAR(150) NOT NULL,
    contrasena_hash  VARCHAR(255) NOT NULL,
    rol              ENUM('Administrador','Empleado') NOT NULL DEFAULT 'Empleado',
    activo           BOOLEAN      NOT NULL DEFAULT TRUE,
    creado_en        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_usuario_correo (correo),
    INDEX idx_usuario_activo     (activo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Tabla: autoparte ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS autoparte (
    id              INT          NOT NULL AUTO_INCREMENT,
    nombre          VARCHAR(150) NOT NULL,
    categoria       VARCHAR(80)  NOT NULL,
    codigo          VARCHAR(50)  NOT NULL,
    compatibilidad  VARCHAR(300),
    ubicacion       VARCHAR(150),
    estado          ENUM('Bueno','Regular','Dañado') NOT NULL DEFAULT 'Bueno',
    stock_actual    INT          NOT NULL DEFAULT 0,
    stock_minimo    INT          NOT NULL DEFAULT 2,
    marca_origen    VARCHAR(80),
    modelo_origen   VARCHAR(80),
    anio_origen     VARCHAR(4),
    vin_origen      VARCHAR(50),
    creado_en       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_autoparte_codigo (codigo),
    INDEX idx_autoparte_categoria  (categoria),
    INDEX idx_autoparte_estado     (estado)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Tabla: movimiento ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS movimiento (
    id               INT  NOT NULL AUTO_INCREMENT,
    autoparte_id     INT  NOT NULL,
    usuario_id       INT  NOT NULL,
    tipo             ENUM('Entrada','Salida') NOT NULL,
    cantidad         INT  NOT NULL,
    motivo           VARCHAR(100),
    fecha            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    stock_resultante INT  NOT NULL,
    PRIMARY KEY (id),
    INDEX idx_mov_autoparte (autoparte_id),
    INDEX idx_mov_tipo      (tipo),
    INDEX idx_mov_fecha     (fecha),
    CONSTRAINT fk_mov_autoparte FOREIGN KEY (autoparte_id)
        REFERENCES autoparte(id) ON DELETE RESTRICT,
    CONSTRAINT fk_mov_usuario FOREIGN KEY (usuario_id)
        REFERENCES usuario(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Tabla: alerta ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS alerta (
    id           INT          NOT NULL AUTO_INCREMENT,
    autoparte_id INT          NOT NULL,
    tipo_alerta  VARCHAR(50)  NOT NULL,
    fecha_alerta DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    estado       ENUM('Pendiente','Cumplida') NOT NULL DEFAULT 'Pendiente',
    PRIMARY KEY (id),
    INDEX idx_alerta_autoparte (autoparte_id),
    INDEX idx_alerta_estado    (estado),
    INDEX idx_alerta_fecha     (fecha_alerta),
    CONSTRAINT fk_alerta_autoparte FOREIGN KEY (autoparte_id)
        REFERENCES autoparte(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Tabla: prediccion ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS prediccion (
    id              INT           NOT NULL AUTO_INCREMENT,
    autoparte_id    INT           NOT NULL,
    usuario_id      INT,
    modelo_usado    VARCHAR(80)   NOT NULL,
    periodo         VARCHAR(20)   NOT NULL,
    valor_prediccion DECIMAL(10,2) NOT NULL,
    fecha_generada  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_pred_autoparte FOREIGN KEY (autoparte_id)
        REFERENCES autoparte(id) ON DELETE CASCADE,
    CONSTRAINT fk_pred_usuario FOREIGN KEY (usuario_id)
        REFERENCES usuario(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Tabla: auditoria ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS auditoria (
    id          INT          NOT NULL AUTO_INCREMENT,
    usuario_id  INT,
    accion      VARCHAR(120) NOT NULL,
    detalle     TEXT,
    fecha       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_auditoria_fecha      (fecha),
    INDEX idx_auditoria_usuario_id (usuario_id),
    INDEX idx_auditoria_accion     (accion)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ── Tabla: autoparte_compatibilidad ────────────────────────────────────────
-- Relación estructurada marca/modelo/año para búsquedas fiables.
-- Complementa el campo VARCHAR libre 'autoparte.compatibilidad'.
CREATE TABLE IF NOT EXISTS autoparte_compatibilidad (
    id            INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    autoparte_id  INT           NOT NULL,
    marca         VARCHAR(80)   NOT NULL,
    modelo        VARCHAR(80)   NOT NULL,
    anio_desde    SMALLINT      NOT NULL,
    anio_hasta    SMALLINT      NOT NULL,
    PRIMARY KEY (id),
    INDEX ix_comp_autoparte    (autoparte_id),
    INDEX ix_comp_marca_modelo (marca, modelo),
    INDEX ix_comp_anio         (anio_desde, anio_hasta),
    CONSTRAINT fk_comp_autoparte
        FOREIGN KEY (autoparte_id)
        REFERENCES autoparte(id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
COMMENT='Compatibilidad estructurada de autopartes por marca/modelo/año';


-- ════════════════════════════════════════════════════════════
--  DATOS INICIALES
-- ════════════════════════════════════════════════════════════

INSERT IGNORE INTO usuario (nombre, correo, contrasena_hash, rol, activo)
VALUES (
    'Administrador',
    'admin@elprado.com',
    '$2b$12$1YR5G7d56xddFJj6ptHyN.Cqlxom50UihqFLadPU2s3PlwDk71y4m',
    'Administrador',
    TRUE
);

INSERT IGNORE INTO autoparte
    (nombre, categoria, codigo, estado, stock_actual, stock_minimo,
     marca_origen, modelo_origen, anio_origen, ubicacion)
VALUES
    ('Alternador 12V',        'Eléctrico',     'ALT-001', 'Bueno',   8,  3, 'Toyota',   'Corolla',  '2018', 'Estante A-1'),
    ('Filtro de aceite',      'Motor',         'FLT-001', 'Bueno',   2,  5, 'Honda',    'Civic',    '2019', 'Estante B-2'),
    ('Bomba de agua',         'Refrigeración', 'BMB-001', 'Regular', 0,  2, 'Chevrolet','Spark',    '2017', 'Estante C-3'),
    ('Frenos ABS delanteros', 'Frenos',        'FRN-001', 'Bueno',  12,  4, 'Ford',     'Explorer', '2020', 'Estante D-1'),
    ('Radiador completo',     'Refrigeración', 'RAD-001', 'Bueno',   5,  2, 'Mazda',    'CX-5',    '2021', 'Estante A-3'),
    ('Inyector combustible',  'Motor',         'INY-001', 'Regular', 1,  3, 'Nissan',   'Sentra',   '2016', 'Estante B-1'),
    ('Amortiguador trasero',  'Suspensión',    'AMT-001', 'Bueno',   6,  2, 'Toyota',   'Hilux',    '2019', 'Estante E-2'),
    ('Palanca de cambios',    'Transmisión',   'PAL-001', 'Bueno',   3,  1, 'Renault',  'Logan',    '2018', 'Estante F-1');

INSERT INTO auditoria (usuario_id, accion, detalle)
SELECT id, 'Sistema inicializado',
       'Base de datos creada con datos de muestra para desarrollo.'
FROM usuario WHERE correo = 'admin@elprado.com' LIMIT 1;

INSERT INTO autoparte_compatibilidad (autoparte_id, marca, modelo, anio_desde, anio_hasta)
SELECT id, 'Toyota', 'Corolla', 2015, 2020 FROM autoparte WHERE codigo = 'ALT-001'
UNION ALL
SELECT id, 'Toyota', 'Camry',   2016, 2021 FROM autoparte WHERE codigo = 'ALT-001'
UNION ALL
SELECT id, 'Honda',  'Civic',   2017, 2022 FROM autoparte WHERE codigo = 'FLT-001'
UNION ALL
SELECT id, 'Honda',  'Accord',  2017, 2022 FROM autoparte WHERE codigo = 'FLT-001';