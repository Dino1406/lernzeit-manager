# Lernzeit-Manager

Webbasierter Lernzeit-Manager für berufsbegleitend Fernstudierende. Entstanden im Kurs **Projekt Software Engineering (ISEF01)**. Team: Roon Hussein, John Hussein und Dino Mevic.

Mit dem Lernzeit-Manager planst du dein Studium realistisch, misst deine ungestörte Lernzeit und reflektierst, ob du deine Ziele erreichst.

## Funktionen

| ID | Prio | Funktion | Ort in der App |
|----|------|----------|----------------|
| R01 | M | Lernziele mit Titel, Typ, Frist (max. 6 Monate) und Soll-Stunden anlegen, bearbeiten, archivieren | Lernziele |
| R02 | M | Grobplanung: Soll-Stunden je Ziel und Kalenderwoche, automatisch verteilbar | Planung → Grobplanung |
| R03 | M | Detailplanung für einen Monat mit Lernblöcken und Zwischenzielen | Planung → Detailplanung |
| R04 | M | Stoppuhr (Start, Pause, Stopp), robust gegen Reload und Browser-Schließen | Stoppuhr |
| R05 | M | Status je Ziel (offen, in Arbeit, erreicht) mit Datum | Lernziele |
| R06 | M | Soll-Ist-Vergleich pro Woche, Fortschritt je Ziel, erreichte Ziele | Dashboard |
| R07 | S | Erinnerung an geplante Lernblöcke (In-App, Browser-Benachrichtigung, tägliche E-Mail) | Banner, E-Mail |
| R08 | S | Erinnerung bei ungeplanter Inaktivität | Banner, E-Mail |
| R09 | S | Lernzeiten nachtragen und korrigieren | Lernzeiten |
| R10 | C | Soll-Stunden-Vorschlag aus ECTS (ECTS × 30 h) | Lernziele (Typ Modul) |
| R11 | C | Vorschlag zum Aufholen bei Rückstand (Minuten pro Woche bis zur Frist) | Dashboard |

| R12 | C | Lernserie (Tage in Folge mit mind. 15 min) mit Wochenleiste und Rekord | Dashboard |
| R13 | C | Lern-Dino „Lerni“ als Maskottchen, dessen Stimmung die Lernserie zeigt | Dashboard, Stoppuhr, Karteikarten |
| R14 | C | Karteikarten-Manager mit Leitner-System (5 Fächer), Abfragemodus und Lernzeit-Buchung | Karteikarten |

Dazu gibt es Login, Registrierung nur mit Hochschuladresse, Datenexport als JSON und Konto-Löschung.

## Technik

| Bereich | Technologie |
|---------|-------------|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| API | tRPC 11 mit TanStack Query |
| Datenbank | PostgreSQL mit Drizzle ORM |
| Authentifizierung | Auth.js (NextAuth v5), E-Mail und Passwort |
| Diagramme | Recharts |
| Tests | Vitest (Fachlogik), GitHub Actions (Typprüfung, Tests, Build) |
| Betrieb | Docker lokal, Vercel mit verwaltetem PostgreSQL (z. B. Neon) |

### Architektur

```
src/
├── app/                  Seiten (App Router)
│   ├── (app)/            geschützter Bereich: Dashboard, Stoppuhr, Lernziele, Planung, Karteikarten, Lernzeiten, Einstellungen
│   ├── login, register   Anmeldung und Registrierung
│   └── api/              tRPC-, Auth- und Cron-Endpunkte
├── components/           wiederverwendbare UI-Bausteine
├── lib/domain.ts         reine Fachlogik (Netto-Lernzeit, Wochen, Soll-Ist, Erinnerungen, Lernserie, Leitner) – getestet
├── server/
│   ├── api/routers/      tRPC-Router: goals, planning, sessions, flashcards, dashboard, account
│   ├── db/               Schema, Migrationen, Seed mit Test-Accounts
│   ├── auth.ts           Auth.js-Konfiguration
│   └── reminders.ts      Erinnerungslogik (In-App und tägliche E-Mail)
└── trpc/                 tRPC-Client für React
```

**Stoppuhr:** Der Server speichert nur Zeitpunkte, also den Start und die Pausen als Intervalle. Die Anzeige berechnet die Netto-Zeit daraus, deshalb bleibt eine Messung auch bei Reload oder Browser-Absturz korrekt.

**Karteikarten:** Leitner-System mit 5 Fächern (Wiederholung nach 1, 2, 4, 8 und 16 Tagen). Gewusste Karten wandern ein Fach weiter, nicht gewusste zurück in Fach 1. Ist der Stapel einem Lernziel zugeordnet, wird die Zeit einer Abfragerunde als Lernzeit gebucht und zählt für Fortschritt und Lernserie.

**Erinnerungen:** Im kostenlosen Vercel-Plan laufen Cron Jobs höchstens einmal täglich. Deshalb gibt es zwei Wege:
- eine tägliche E-Mail um 7 Uhr (`vercel.json`, Endpunkt `/api/cron/reminders`)
- In-App-Hinweise, solange die App geöffnet ist, optional als Browser-Benachrichtigung

Ohne SMTP-Zugangsdaten werden die E-Mails nur ins Server-Log geschrieben.

## Lokal starten

Voraussetzungen: Node.js 22 und Docker.

```bash
git clone https://github.com/Dino1406/lernzeit-manager.git
cd lernzeit-manager
npm install
cp .env.example .env            # danach AUTH_SECRET setzen: npx auth secret
docker compose up -d            # PostgreSQL auf Port 5432
npm run db:migrate              # Tabellen anlegen
npm run db:seed                 # Test-Accounts mit Beispieldaten
npm run dev                     # http://localhost:3000
```

Tests und Typprüfung:

```bash
npm test
npm run lint
```

## Test-Accounts

Die Test-Accounts legt `npm run db:seed` an. Ihre Adressen sind von der Domain-Prüfung bei der Registrierung ausgenommen.

| E-Mail | Passwort | Inhalt |
|--------|----------|--------|
| tutor@test.lernzeit.de | Tutor2026! | Beispieldaten: 4 Lernziele, Planung, 4 Wochen Lernzeiten, Karteikarten-Stapel |
| student@test.lernzeit.de | Student2026! | wie oben |
| leer@test.lernzeit.de | Leer2026! | leeres Konto, um die App von Anfang an zu testen |

## Deployment auf Vercel

1. Eine kostenlose PostgreSQL-Datenbank anlegen, z. B. bei [Neon](https://neon.tech), und den Connection-String kopieren.
2. Das Repository in [Vercel](https://vercel.com/new) importieren.
3. Die Umgebungsvariablen aus `.env.example` setzen: `DATABASE_URL`, `AUTH_SECRET`, `ALLOWED_EMAIL_DOMAINS`, `APP_TIMEZONE`, `CRON_SECRET` und optional die SMTP-Werte.
4. Einmal lokal gegen die Produktionsdatenbank ausführen: `DATABASE_URL=… npm run db:migrate && DATABASE_URL=… npm run db:seed`.
5. Deployen. Jeder Merge in `main` wird danach automatisch ausgerollt.

## Arbeitsweise im Team

- `main` ist geschützt. Änderungen kommen nur per Pull Request mit Review durch ein zweites Teammitglied.
- Commit-Nachrichten folgen dem Muster `feat: …`, `fix: …`, `docs: …`, `test: …`.
- Die CI (GitHub Actions) prüft Typen, Tests und Build bei jedem Push und Pull Request.
