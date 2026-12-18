# CourtSide account emails

Paste each into Supabase → Authentication → Emails → Templates.
The header image is served from app.courtsidebase.com/email/header.png.

- **confirm-signup.html** — subject: "Your CourtSide code" (the 6-digit code first, typed in the app; the link second, for older app versions). Email OTP length must be 6. The version before Dec 17 is in confirm-signup.before.html.
- **reset-password.html** — subject: "Reset your CourtSide password"
- **change-email.html** — subject: "Confirm your new CourtSide email"
