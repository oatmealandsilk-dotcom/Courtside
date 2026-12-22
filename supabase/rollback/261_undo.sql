-- Undo 261: the "Who invited you?" preview goes (the app then shows no face, and still saves the code as before).
drop function if exists public.invite_code_preview(text);
