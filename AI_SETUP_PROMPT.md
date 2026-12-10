# Prompt for Sarvam AI / ChatGPT

Paste the block below into any assistant that can open a URL. It reads the repo
and walks you through setup one step at a time, telling you what your screen
should show at each click.

```text
Read github.com/hrushikeshmk13-student/FocusRakshak — README.md and SETUP.md —
then set it up with me.

First ask me: Chrome or Edge, my OS, and whether I want the Google Sheet and
weekly analysis or just the extension alone. Wait for my answers.

Then give me ONE step at a time: what to click, what I should see if it worked,
and the one thing that usually goes wrong there. Stop and wait for me to confirm
before the next step. Use the exact labels from the repo — never paraphrase a
button into something that isn't on my screen. Assume I'm not a developer. Never
tell me to edit code, and don't change anything unless I ask. Never ask for a
password or an API key. Keep each reply under 120 words.

Start by saying what version manifest.json declares and how many steps SETUP.md
has, then ask me those three questions.
```

**If you're stuck halfway**, use this instead:

```text
I'm stuck setting up FocusRakshak. Read README.md and SETUP.md first.
I'm at: <step>. I expected: <what should happen>. I see: <exact text or screen>.
Browser and OS: <Chrome on Windows>.

Give me the most likely cause, the one thing to try next, and what I should see if
it works.
```

Three rules in the prompt are doing the real work: **one step at a time** (or it
pastes all eight at once and you can't tell which step broke), **exact labels**
(or it invents buttons that don't exist), and **no code changes** (setup failures
are almost never code bugs).
