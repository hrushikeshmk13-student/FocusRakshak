# Setup, screen by screen

Eight steps, about 25 minutes. Chrome or Edge on a computer, and a Google
account. Each step ends with what you should see — if you don't see it, stop
there.

**1. Get the files.** Open `github.com/hrushikeshmk13-student/FocusRakshak` →
green **Code** → **Download ZIP** → unzip it. You should see a folder
`FocusRakshak-main` with `manifest.json` inside. Move it to Documents and never
move it again: Chrome reads the code from that exact path on every launch.

**2. Load it.** Go to `chrome://extensions` (Edge: `edge://extensions`) → turn
**Developer mode** on, top-right → **Load unpacked** → pick the
`FocusRakshak-main` folder itself. You should see a FocusRakshak card, version
1.8.1, no red **Errors** button. Allow the "read and change all your data"
warning — that is what a guard that runs on every site needs. Pin it from the
puzzle-piece icon.

**3. Meet the card.** Open any site that is not on your allow list and stay for
5 minutes. A dark card appears with your quote, then **"Are you here by traction
or distraction?"** and two buttons. **Traction** is greyed for 15 seconds
("Take a breath · 15s") — that pause is the product. Click **Distraction** and
you get a note form; save it, press **Back to study**. That note is what the
weekly read-out will talk about.

**4. Change four settings.** Click the toolbar icon. Set **Your quote** to a
sentence in your own voice. Add your real study sites to **Allow domains**, one
per line. Put `youtube.com/shorts` in **Strictly block URLs** for a hard ban — no
pass, no override. Raise **First alert after** to 10 if 5 feels naggy. Press
**Save**; you should see "Saved". There is no auto-save — closing without saving
loses your edits.

**5. Make the sheet.** Go to `sheets.new` → rename it to exactly
**`FocusRakshak Log`**. **Extensions → Apps Script** → delete the sample code →
paste `apps-script/Code.gs` → **Save**. Then **Deploy → New deployment** → gear →
**Web app** → Execute as **Me**, Who has access **Anyone** → **Deploy** →
**Authorize** → **Advanced** → **Go to (unsafe)** → **Allow**. Copy the URL
ending in `/exec`. The "unverified app" warning is normal: it is your own script,
and it can only touch this one sheet.

**6. Wire it up.** Popup → **Weekly analysis sync** → paste the URL → **Save** →
**Send test row**. You should see "Test row sent — check your sheet's Log tab."
Open the Log tab: a header row plus one row underneath. Then **Upload existing
entries** for notes you already wrote. Keep that URL private — anyone holding it
can add rows to the sheet.

**7. Connect Sarvam AI.** In your Sarvam AI account, connect **Google Sheets**
using the **same Google account that owns the sheet**. A different account sees a
different Drive and reports "not found". Test it before trusting it: ask it to
read your `FocusRakshak Log` sheet, Log tab, and show the header row and last
three rows. If you see the header, the read works.

**8. Schedule the job.** Paste this as the schedule brief:

> Every Saturday at 10:00 IST, read the "FocusRakshak Log" Google Sheet, Log tab
> (columns: receivedAt, type, date, ts, kind, what, why, from, passesUsed,
> shortsViewed). Analyse the last 7 days: distraction entries, top 'what'
> triggers, what I was pulled from, time-of-day and day-of-week patterns, traction
> vs distraction, passes per day, week-on-week trend. Give a short warm read-out,
> one insight, one tweak, and ask before changing any code.

Run it once by hand. You should see numbers over seven days, not a description of
what it would do. If it mentions Lorem, Ipsum or "test row", delete those demo
rows from the Log tab — they skew every count.

**If something doesn't match:** no card at all means the site is allow-listed or
the dwell time hasn't passed. Traction greyed forever means the pause or no passes
left today. Settings vanished means Save wasn't pressed. Sheet empty after a test
row means you're on the wrong tab. "Spreadsheet not found" means the wrong Google
account. Job never fires means it was scheduled on a different Sarvam AI account.
