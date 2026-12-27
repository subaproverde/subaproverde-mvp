begin;
alter table public.spv_training_learners drop constraint if exists spv_training_learners_username_check;
alter table public.spv_training_learners add constraint spv_training_learners_username_check check (
 username ~ '^[a-z0-9._-]{3,40}$' or
 (char_length(username)<=254 and username ~ '^[a-z0-9._+%-]+@[a-z0-9-]+([.][a-z0-9-]+)+$')
);
commit;
