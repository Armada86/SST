CREATE TABLE IF NOT EXISTS players (
    id         integer PRIMARY KEY,
    name       text NOT NULL,
    mobile     text NOT NULL DEFAULT '',
    birth_date date,
    photo      bytea
);

CREATE TABLE IF NOT EXISTS levels (
    name     text PRIMARY KEY,
    settings jsonb NOT NULL
);

-- Player and level are copied into each result, so a score sheet survives
-- deleting or editing either one.
CREATE TABLE IF NOT EXISTS results (
    id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    player_id        integer NOT NULL,
    player_name      text NOT NULL,
    level_name       text NOT NULL,
    balls            integer NOT NULL,
    greens           integer NOT NULL,
    purples          integer NOT NULL,
    reds             integer NOT NULL,
    offsides         integer NOT NULL,
    score            integer NOT NULL,
    duration_seconds double precision NOT NULL,
    played_at        timestamptz NOT NULL
);
