-- A reset-issued temporary credential may authenticate once, but the account
-- cannot continue using protected areas until a permanent password is chosen.
alter table users
  add column if not exists must_change_password boolean not null default false;
