CREATE SCHEMA IF NOT EXISTS "crux";
REVOKE ALL ON SCHEMA "crux" FROM PUBLIC;

CREATE TABLE "crux"."athlete_state" (
    "user_id" UUID PRIMARY KEY,
    "revision" INTEGER NOT NULL CHECK ("revision" > 0),
    "change_id" UUID NOT NULL,
    "payload" JSONB NOT NULL CHECK (jsonb_typeof("payload") = 'object'),
    "updated_at" TIMESTAMPTZ(3) NOT NULL
);

REVOKE ALL ON TABLE "crux"."athlete_state" FROM PUBLIC;
