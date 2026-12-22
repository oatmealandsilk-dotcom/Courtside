-- Undo 262: the dropdown goes (the app then shows only the exact match, from invite_code_preview).
drop function if exists public.invite_code_search(text);
