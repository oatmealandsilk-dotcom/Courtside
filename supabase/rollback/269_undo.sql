-- Undoes migration 269 (lit courts seen from far away). The app then finds them from court_rings, as before it ran.
drop function if exists public.lit_courts_in(double precision, double precision, double precision, double precision, timestamptz);
notify pgrst, 'reload schema';
